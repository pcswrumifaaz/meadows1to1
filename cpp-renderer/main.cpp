#include <webgpu/webgpu_cpp.h>
#include <emscripten/emscripten.h>
#include <emscripten/html5.h>
#include <algorithm>
#include <cmath>
#include <cstdint>
#include <iostream>
#include <string>

namespace {
constexpr uint32_t GRID = 160;
constexpr float EXTENT = 7000.0f;
struct alignas(16) Uniforms { float mvp[16]; float light[4]; };

wgpu::Instance instance;
wgpu::Adapter adapter;
wgpu::Device device;
wgpu::Surface surface;
wgpu::TextureFormat format;
wgpu::RenderPipeline pipeline;
wgpu::Buffer uniformsBuffer;
wgpu::BindGroup bindGroup;
wgpu::Texture depthTexture;
wgpu::TextureView depthView;
uint32_t width=1280,height=720;
float yaw=0.65f,pitch=0.32f,distance=7600.0f;
bool dragging=false;
double lastX=0,lastY=0;

void multiply(const float a[16],const float b[16],float out[16]){
  for(int c=0;c<4;c++)for(int r=0;r<4;r++){
    out[c*4+r]=0;
    for(int k=0;k<4;k++)out[c*4+r]+=a[k*4+r]*b[c*4+k];
  }
}
void perspective(float f,float aspect,float n,float farZ,float o[16]){
  for(int i=0;i<16;i++)o[i]=0;
  float q=1.0f/std::tan(f*0.5f);
  o[0]=q/aspect;o[5]=q;o[10]=(farZ+n)/(n-farZ);o[11]=-1;o[14]=(2*farZ*n)/(n-farZ);
}
void lookAt(float ex,float ey,float ez,float tx,float ty,float tz,float o[16]){
  float fx=tx-ex,fy=ty-ey,fz=tz-ez,fl=std::sqrt(fx*fx+fy*fy+fz*fz);
  fx/=fl;fy/=fl;fz/=fl;
  float sx=-fz,sy=0,sz=fx,sl=std::sqrt(sx*sx+sz*sz);
  sx/=sl;sz/=sl;
  float ux=sy*fz-sz*fy,uy=sz*fx-sx*fz,uz=sx*fy-sy*fx;
  o[0]=sx;o[1]=ux;o[2]=-fx;o[3]=0;
  o[4]=sy;o[5]=uy;o[6]=-fy;o[7]=0;
  o[8]=sz;o[9]=uz;o[10]=-fz;o[11]=0;
  o[12]=-(sx*ex+sy*ey+sz*ez);
  o[13]=-(ux*ex+uy*ey+uz*ez);
  o[14]=fx*ex+fy*ey+fz*ez;o[15]=1;
}

const char shader[] = R"(
struct Scene { mvp: mat4x4f, light: vec4f };
@group(0) @binding(0) var<uniform> scene: Scene;
struct Out { @builtin(position) position: vec4f, @location(0) normal: vec3f, @location(1) elevation: f32 };

fn heightAt(x:f32,z:f32)->f32 {
  let r=length(vec2f(x,z));
  let cone=1100.0+2300.0*exp(-r/900.0);
  let ridges=18.0*sin(x*0.006+z*0.002)*cos(z*0.007-x*0.001);
  return cone+ridges+7.0*sin(x*0.015)*sin(z*0.013);
}
@vertex fn vs_main(@builtin(vertex_index) id:u32)->Out {
  let cell=id/6u;
  let corner=id%6u;
  let offsets=array<vec2u,6>(vec2u(0u,0u),vec2u(0u,1u),vec2u(1u,0u),vec2u(1u,0u),vec2u(0u,1u),vec2u(1u,1u));
  let col=cell%(GRID-1u);
  let row=cell/(GRID-1u);
  let gx=col+offsets[corner].x;
  let gz=row+offsets[corner].y;
  let x=(f32(gx)/f32(GRID-1u)*2.0-1.0)*EXTENT;
  let z=(f32(gz)/f32(GRID-1u)*2.0-1.0)*EXTENT;
  let h=heightAt(x,z);
  let dx=(heightAt(x+12.0,z)-heightAt(x-12.0,z))/24.0;
  let dz=(heightAt(x,z+12.0)-heightAt(x,z-12.0))/24.0;
  var out:Out;
  out.position=scene.mvp*vec4f(x,h,z,1.0);
  out.normal=normalize(vec3f(-dx,1.0,-dz));
  out.elevation=h;
  return out;
}
@fragment fn fs_main(input:Out)->@location(0) vec4f {
  let grass=vec3f(0.16,0.28,0.14);
  let alpine=vec3f(0.34,0.35,0.28);
  let rock=vec3f(0.43,0.40,0.35);
  let snow=vec3f(0.88,0.91,0.94);
  var base=mix(grass,alpine,smoothstep(1450.0,2050.0,input.elevation));
  base=mix(base,rock,smoothstep(2050.0,2700.0,input.elevation));
  base=mix(base,snow,smoothstep(2850.0,3250.0,input.elevation));
  let diffuse=max(dot(normalize(input.normal),normalize(scene.light.xyz)),0.0);
  return vec4f(base*(0.38+0.82*diffuse),1.0);
}
)";

void createDepth(){
  if(depthTexture)depthTexture.Destroy();
  wgpu::TextureDescriptor d{};
  d.size={width,height,1};d.mipLevelCount=1;d.sampleCount=1;
  d.dimension=wgpu::TextureDimension::e2D;
  d.format=wgpu::TextureFormat::Depth24Plus;
  d.usage=wgpu::TextureUsage::RenderAttachment;
  depthTexture=device.CreateTexture(&d);
  depthView=depthTexture.CreateView();
}
void configureSurface(){
  int w=0,h=0;
  emscripten_get_canvas_element_size("#canvas",&w,&h);
  width=static_cast<uint32_t>(std::max(1,w));height=static_cast<uint32_t>(std::max(1,h));
  wgpu::SurfaceCapabilities caps{};surface.GetCapabilities(adapter,&caps);
  format=caps.formats[0];
  wgpu::SurfaceConfiguration c{};
  c.device=device;c.format=format;c.usage=wgpu::TextureUsage::RenderAttachment;
  c.width=width;c.height=height;c.presentMode=wgpu::PresentMode::Fifo;
  surface.Configure(&c);createDepth();
}
void createPipeline(){
  wgpu::ShaderSourceWGSL source{};source.code=shader;
  wgpu::ShaderModuleDescriptor smd{};smd.nextInChain=&source;
  auto module=device.CreateShaderModule(&smd);
  wgpu::ColorTargetState target{};target.format=format;
  wgpu::FragmentState fragment{};fragment.module=module;
  fragment.entryPoint="fs_main";fragment.targetCount=1;fragment.targets=&target;
  wgpu::DepthStencilState depth{};depth.format=wgpu::TextureFormat::Depth24Plus;
  depth.depthWriteEnabled=true;depth.depthCompare=wgpu::CompareFunction::Less;
  wgpu::PrimitiveState primitive{};primitive.topology=wgpu::PrimitiveTopology::TriangleList;
  primitive.cullMode=wgpu::CullMode::None;
  wgpu::RenderPipelineDescriptor d{};
  d.vertex.module=module;d.vertex.entryPoint="vs_main";
  d.fragment=&fragment;d.primitive=primitive;d.depthStencil=&depth;
  pipeline=device.CreateRenderPipeline(&d);
  wgpu::BufferDescriptor ub{};ub.size=sizeof(Uniforms);
  ub.usage=wgpu::BufferUsage::Uniform|wgpu::BufferUsage::CopyDst;
  uniformsBuffer=device.CreateBuffer(&ub);
  auto layout=pipeline.GetBindGroupLayout(0);
  wgpu::BindGroupEntry entry{};entry.binding=0;entry.buffer=uniformsBuffer;
  entry.offset=0;entry.size=sizeof(Uniforms);
  wgpu::BindGroupDescriptor bg{};bg.layout=layout;bg.entryCount=1;bg.entries=&entry;
  bindGroup=device.CreateBindGroup(&bg);
}
void render(){
  wgpu::SurfaceTexture current{};surface.GetCurrentTexture(&current);
  if(current.status!=wgpu::SurfaceGetCurrentTextureStatus::SuccessOptimal &&
     current.status!=wgpu::SurfaceGetCurrentTextureStatus::SuccessSuboptimal)return;
  float tx=0,ty=1650,tz=0;
  float ex=std::sin(yaw)*distance*std::cos(pitch);
  float ey=ty+std::sin(pitch)*distance;
  float ez=std::cos(yaw)*distance*std::cos(pitch);
  float view[16],proj[16],mvp[16];
  lookAt(ex,ey,ez,tx,ty,tz,view);
  perspective(0.78f,float(width)/float(height),2.0f,30000.0f,proj);
  multiply(proj,view,mvp);
  Uniforms u{};std::copy(mvp,mvp+16,u.mvp);
  u.light[0]=-0.45f;u.light[1]=0.82f;u.light[2]=0.35f;
  device.GetQueue().WriteBuffer(uniformsBuffer,0,&u,sizeof(u));
  wgpu::RenderPassColorAttachment color{};
  color.view=current.texture.CreateView();color.loadOp=wgpu::LoadOp::Clear;
  color.storeOp=wgpu::StoreOp::Store;color.clearValue={0.66,0.78,0.86,1.0};
  wgpu::RenderPassDepthStencilAttachment depth{};
  depth.view=depthView;depth.depthClearValue=1.0f;
  depth.depthLoadOp=wgpu::LoadOp::Clear;depth.depthStoreOp=wgpu::StoreOp::Store;
  wgpu::RenderPassDescriptor rp{};rp.colorAttachmentCount=1;
  rp.colorAttachments=&color;rp.depthStencilAttachment=&depth;
  auto encoder=device.CreateCommandEncoder();
  auto pass=encoder.BeginRenderPass(&rp);
  pass.SetPipeline(pipeline);pass.SetBindGroup(0,bindGroup);
  pass.Draw((GRID-1u)*(GRID-1u)*6u);pass.End();
  auto commands=encoder.Finish();device.GetQueue().Submit(1,&commands);
}
EM_BOOL down(int,const EmscriptenMouseEvent* e,void*){dragging=true;lastX=e->canvasX;lastY=e->canvasY;return EM_TRUE;}
EM_BOOL up(int,const EmscriptenMouseEvent*,void*){dragging=false;return EM_TRUE;}
EM_BOOL move(int,const EmscriptenMouseEvent* e,void*){
  if(dragging){yaw-=float(e->canvasX-lastX)*0.004f;pitch=std::clamp(pitch+float(e->canvasY-lastY)*0.003f,0.08f,1.15f);lastX=e->canvasX;lastY=e->canvasY;}
  return EM_TRUE;
}
EM_BOOL wheel(int,const EmscriptenWheelEvent* e,void*){distance=std::clamp(distance+float(e->deltaY)*3.0f,2600.0f,18000.0f);return EM_TRUE;}
EM_BOOL resize(int,const EmscriptenUiEvent*,void*){
  EM_ASM({const c=document.querySelector("#canvas");c.width=Math.max(1,innerWidth*devicePixelRatio);c.height=Math.max(1,innerHeight*devicePixelRatio);});
  configureSurface();return EM_TRUE;
}
void initialize(){
  wgpu::InstanceDescriptor id{};
  id.capabilities.timedWaitAnyEnable=true;
  instance=wgpu::CreateInstance(&id);
  auto af=instance.RequestAdapter(nullptr,wgpu::CallbackMode::WaitAnyOnly,
    [](wgpu::RequestAdapterStatus s,wgpu::Adapter a,wgpu::StringView message){
      if(s!=wgpu::RequestAdapterStatus::Success){std::cerr<<"Adapter error: "<<std::string(message.data ? message.data : "", message.length)<<"\n";return;}
      adapter=std::move(a);
    });
  instance.WaitAny(af,UINT64_MAX);
  if(!adapter){std::cerr<<"No WebGPU adapter available\n";return;}
  wgpu::DeviceDescriptor dd{};
  dd.SetUncapturedErrorCallback([](const wgpu::Device&,wgpu::ErrorType t,wgpu::StringView m){std::cerr<<"GPU error "<<static_cast<int>(t)<<": "<<std::string(m.data ? m.data : "", m.length)<<"\n";});
  auto df=adapter.RequestDevice(&dd,wgpu::CallbackMode::WaitAnyOnly,
    [](wgpu::RequestDeviceStatus s,wgpu::Device d,wgpu::StringView message){
      if(s!=wgpu::RequestDeviceStatus::Success){std::cerr<<"Device error: "<<std::string(message.data ? message.data : "", message.length)<<"\n";return;}
      device=std::move(d);
    });
  instance.WaitAny(df,UINT64_MAX);
  if(!device){std::cerr<<"Could not create WebGPU device\n";return;}
  wgpu::EmscriptenSurfaceSourceCanvasHTMLSelector canvas{};canvas.selector="#canvas";
  wgpu::SurfaceDescriptor sd{};sd.nextInChain=&canvas;surface=instance.CreateSurface(&sd);
  configureSurface();createPipeline();
  emscripten_set_mousedown_callback("#canvas",nullptr,EM_TRUE,down);
  emscripten_set_mouseup_callback(EMSCRIPTEN_EVENT_TARGET_WINDOW,nullptr,EM_TRUE,up);
  emscripten_set_mousemove_callback("#canvas",nullptr,EM_TRUE,move);
  emscripten_set_wheel_callback("#canvas",nullptr,EM_TRUE,wheel);
  emscripten_set_resize_callback(EMSCRIPTEN_EVENT_TARGET_WINDOW,nullptr,EM_TRUE,resize);
  std::cout<<"C++ WebGPU mountain renderer ready\n";
  emscripten_set_main_loop(render,0,false);
}
}
int main(){
  EM_ASM({const c=document.querySelector("#canvas");c.width=Math.max(1,innerWidth*devicePixelRatio);c.height=Math.max(1,innerHeight*devicePixelRatio);});
  initialize();return 0;
}