/* CIV E 265 · Orthographic model viewer. All geometry stays in the browser. */
(() => {
  'use strict';
  const PI = Math.PI, DEG = PI / 180, N = 768;
  const clamp = (n, lo, hi) => Math.max(lo, Math.min(n, hi));
  const dot = (x, y, z, v) => x*v[0]+y*v[1]+z*v[2];
  const light = basis(-49*DEG, 53*DEG);

  function basis(yaw, pitch) {
    const s = Math.sin(yaw), c = Math.cos(yaw), t = Math.sin(pitch), h = Math.cos(pitch);
    return { right: [c,0,-s], up: [-s*t,h,-c*t], eye: [s*h,t,c*h] };
  }

  function unpack(buffer) {
    const header = new DataView(buffer);
    const v = header.getUint32(0,true), f = header.getUint32(4,true);
    const Index = v > 65535 ? Uint32Array : Uint16Array;
    const offset = 8 + 6*v, end = offset + 3*f*Index.BYTES_PER_ELEMENT;
    if (!v || !f || end + 4*f > buffer.byteLength) throw Error('Incomplete model');
    const raw = new Int16Array(buffer, 8, 3*v);
    const pos = Float32Array.from(raw, x => x/32767);
    const idx = offset % Index.BYTES_PER_ELEMENT ?
      new Index(buffer.slice(offset, end)) : new Index(buffer, offset, 3*f);
    const rgba = new Uint8Array(buffer, end, 4*f);
    const normal = new Float32Array(3*f);
    let floor = 1;
    for (let i=1; i<pos.length; i+=3) floor = Math.min(floor,pos[i]);
    for (let i=0; i<idx.length; i+=3) {
      const a = 3*idx[i], b = 3*idx[i+1], c = 3*idx[i+2];
      if (Math.max(a,b,c) >= pos.length) throw Error('Invalid model index');
      const u=pos[b]-pos[a], w=pos[b+1]-pos[a+1], t=pos[b+2]-pos[a+2];
      const p=pos[c]-pos[a], q=pos[c+1]-pos[a+1], r=pos[c+2]-pos[a+2];
      const x=w*r-t*q, y=t*p-u*r, z=u*q-w*p, len=Math.sqrt(x*x+y*y+z*z)||1;
      normal[i]=x/len; normal[i+1]=y/len; normal[i+2]=z/len;
    }
    return {v,f,pos,idx,rgba,normal,floor};
  }

  // One shared triangle rasterizer builds the studio lighting and provides
  // a local fallback for browsers with hardware acceleration switched off.
  function raster(mesh, xyz, width, height, depth, pixels, colors, wire=false) {
    const indices = mesh.idx;
    depth.fill(-10);
    for (let i=0, j=0; i<indices.length; i+=3,j++) {
      if (!mesh.rgba[4*j+3]) continue;
      const a=3*indices[i], b=3*indices[i+1], c=3*indices[i+2];
      const x=xyz[a], y=xyz[a+1], z=xyz[a+2];
      const bx=xyz[b], by=xyz[b+1], cx=xyz[c], cy=xyz[c+1];
      const x0=Math.max(0,Math.ceil(Math.min(x,bx,cx)));
      const y0=Math.max(0,Math.ceil(Math.min(y,by,cy)));
      const x1=Math.min(width-1,Math.floor(Math.max(x,bx,cx)));
      const y1=Math.min(height-1,Math.floor(Math.max(y,by,cy)));
      if (x0>x1 || y0>y1) continue;
      const det=(bx-x)*(cy-y)-(by-y)*(cx-x);
      if (Math.abs(det)<1e-7) continue;
      const ux=(cy-y)/det, uy=(x-cx)/det, vx=(y-by)/det, vy=(bx-x)/det;
      const dz1=xyz[b+2]-z, dz2=xyz[c+2]-z;
      const e1=(Math.abs(ux)+Math.abs(uy))*.47;
      const e2=(Math.abs(vx)+Math.abs(vy))*.47;
      const e3=(Math.abs(ux+vx)+Math.abs(uy+vy))*.47;
      for (let row=y0; row<=y1; row++) {
        let u=(x0-x)*ux+(row-y)*uy, v=(x0-x)*vx+(row-y)*vy;
        for (let col=x0,k=row*width+x0; col<=x1; col++,k++,u+=ux,v+=vx) {
          if (u < -1e-6 || v < -1e-6 || u+v > 1.000001) continue;
          const d=z+u*dz1+v*dz2;
          if (d<=depth[k]) continue;
          depth[k]=d;
          if (pixels) pixels[k]=wire && (u<e1 || v<e2 || 1-u-v<e3) ? 0xff4b4843 : colors[j];
        }
      }
    }
  }

  // Two separable box filters approximate a soft shadow at a stable world scale.
  function blur(values, tmp, r) {
    for (let pass=0; pass<4; pass++) {
      const input=pass%2 ? tmp : values, output=pass%2 ? values : tmp;
      for (let y=0; y<N; y++) {
        let sum=0, i=N*y;
        for (let x=0; x<r; x++) sum+=input[i+x];
        for (let x=0; x<N; x++) {
          if (x+r<N) sum+=input[i+x+r];
          if (x>r) sum-=input[i+x-r-1];
          output[x*N+y]=sum/(2*r+1);
        }
      }
    }
  }

  function studio(mesh) {
    const {pos,floor}=mesh, xyz=new Float32Array(pos.length);
    const depth=new Float32Array(N*N), tmp=new Float32Array(N*N);
    const map=new Uint8Array(N*N*4);
    const {eye,right,up}=light;
    // RG stores 16-bit light-space depth. B stores the combined floor shadows.
    for (let i=0; i<pos.length; i+=3) {
      const x=pos[i], y=pos[i+1], z=pos[i+2];
      xyz[i]=(dot(x,y,z,right)/4+.5)*N-.5;
      xyz[i+1]=(dot(x,y,z,up)/4+.5)*N-.5;
      xyz[i+2]=dot(x,y,z,eye);
    }
    raster(mesh,xyz,N,N,depth);
    for (let i=0; i<N*N; i++) {
      const d=Math.max(0,(depth[i]+2)*16383.75);
      map[4*i]=d>>8; map[4*i+1]=d&255;
    }
    for (let p=0; p<2; p++) {
      for (let i=0; i<pos.length; i+=3) {
        const h=pos[i+1]-floor, k=p ? h/eye[1] : 0;
        xyz[i]=((pos[i]-k*eye[0])/6+.5)*N-.5;
        xyz[i+1]=((pos[i+2]-k*eye[2])/6+.5)*N-.5;
        xyz[i+2]=-h;
      }
      raster(mesh,xyz,N,N,depth);
      for (let i=0; i<N*N; i++) depth[i]=depth[i]<-3 ? 0 : p ? 42 : 73*Math.exp(7*depth[i]);
      blur(depth,tmp,p ? 3 : 6);
      for (let i=0; i<N*N; i++) map[4*i+2]+=Math.round(depth[i]);
    }
    return map;
  }

  function software(canvas, mesh, map, bg) {
    const ctx=canvas.getContext('2d', {alpha:false});
    if (!ctx) throw Error('Canvas is unavailable');
    const ground=document.createElement('canvas');
    ground.width=ground.height=N;
    const gc=ground.getContext('2d'), mask=gc.createImageData(N,N);
    for (let i=0; i<map.length; i+=4) {
      mask.data[i]=25; mask.data[i+1]=26; mask.data[i+2]=30; mask.data[i+3]=map[i+2];
    }
    gc.putImageData(mask,0,0);
    const {pos,normal,rgba,floor}=mesh, xyz=new Float32Array(pos.length);
    const colors=new Uint32Array(mesh.f);
    let depth;
    return {
      draw({right,up,eye,cx,cy,scale,mode,shade}) {
        const w=canvas.width, h=canvas.height;
        if (!depth || depth.length!==w*h) depth=new Float32Array(w*h);
        ctx.fillStyle=bg; ctx.fillRect(0,0,w,h);
        if (shade>0) {
          const s=scale*6/N;
          ctx.save();
          ctx.globalAlpha=shade;
          ctx.setTransform(right[0]*s,-up[0]*s,right[2]*s,-up[2]*s,
            cx+scale*dot(-3,floor,-3,right),cy-scale*dot(-3,floor,-3,up));
          ctx.drawImage(ground,0,0);
          ctx.restore();
        }
        const im=ctx.getImageData(0,0,w,h);
        for (let i=0; i<pos.length; i+=3) {
          const x=pos[i], y=pos[i+1], z=pos[i+2];
          xyz[i]=cx+scale*dot(x,y,z,right); xyz[i+1]=cy-scale*dot(x,y,z,up);
          xyz[i+2]=dot(x,y,z,eye);
        }
        for (let j=0; j<mesh.f; j++) {
          const n=3*j, i=4*j, x=normal[n], y=normal[n+1], z=normal[n+2];
          const sign=dot(x,y,z,eye)<0 ? -1 : 1;
          const k=.665+.107*y*sign+.38*Math.max(0,dot(x,y,z,light.eye)*sign);
          const a=mode ? 1 : rgba[i+3]/255;
          const t=(1-a)*215+5;
          const r=Math.min(255,t+(mode?219:rgba[i])*k*a);
          const g=Math.min(255,t+(mode?215:rgba[i+1])*k*a);
          const b=Math.min(255,t+(mode?206:rgba[i+2])*k*a);
          colors[j]=0xff000000|(b<<16)|(g<<8)|r;
        }
        raster(mesh,xyz,w,h,depth,new Uint32Array(im.data.buffer),colors,mode===2);
        ctx.putImageData(im,0,0);
      },
      dispose() { ground.width=ground.height=0; }
    };
  }

  function hardware(gl, mesh, map, bg) {
    const derivatives=!!gl.getExtension('OES_standard_derivatives');
    const program=gl.createProgram();
    function attach(type, code) {
      const shader=gl.createShader(type);
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      if (!gl.getShaderParameter(shader,gl.COMPILE_STATUS)) {
        const err=gl.getShaderInfoLog(shader);
        gl.deleteShader(shader);
        throw Error(err);
      }
      gl.attachShader(program,shader); gl.deleteShader(shader);
    }
    attach(gl.VERTEX_SHADER,`
      attribute vec3 aPos, aNormal;
      attribute vec2 aSide;
      attribute vec4 aColor;
      uniform vec3 right, up, eye;
      uniform vec2 size, shift;
      uniform float floorY;
      uniform bool ground;
      varying vec3 p,n,side;
      varying vec4 paint;
      void main() {
        p=ground ? vec3(3.0*aPos.x, floorY, 3.0*aPos.z) : aPos;
        n=aNormal;
        paint=aColor;
        side=vec3(aSide,1.0-aSide.x-aSide.y);
        gl_Position=vec4(shift+size*vec2(dot(p,right),dot(p,up)), -dot(p,eye)/5.0, 1.0);
      }
    `);
    attach(gl.FRAGMENT_SHADER,`
      ${derivatives ? '#extension GL_OES_standard_derivatives : enable' : ''}
      precision highp float;
      uniform sampler2D studio;
      uniform vec3 eye, sun, sunX, sunY, paper;
      uniform float shade;
      uniform bool ground;
      uniform int mode;
      varying vec3 p,n,side;
      varying vec4 paint;
      float visibility(vec3 normal, float ndl) {
        vec3 point=p+0.005*normal;
        vec2 uv=0.5+0.25*vec2(dot(point,sunX),dot(point,sunY));
        float d=0.5+0.25*dot(point,sun)+0.0007;
        float result=0.0;
        for (int y=-1; y<=1; y++) for (int x=-1; x<=1; x++) {
          vec2 stepUV=vec2(float(x),float(y))/${N}.0;
          vec2 packedRG=texture2D(studio,uv+stepUV).rg;
          float shadow=dot(packedRG,vec2(256.0,1.0)/257.0);
          float bias=0.00065+(1.0-ndl)*0.002;
          result+=smoothstep(-bias,bias,d-shadow);
        }
        return result/9.0;
      }
      void main() {
        if (ground) {
          float a=texture2D(studio,p.xz/6.0+0.5).b*shade;
          gl_FragColor=vec4(mix(paper,vec3(.098,.102,.118),a),1.0);
          return;
        }
        vec3 normal=dot(n,eye)<0.0 ? -n : n;
        float s=max(dot(normal,sun),0.0);
        float key=s>0.0 ? visibility(normal,s)*s : 0.0;
        float sky=0.5+normal.y*0.5;
        float rim=pow(clamp(1.0-dot(normal,eye),0.0,1.0),3.0);
        vec3 base=mode==0 ? paint.rgb : vec3(.858,.843,.808);
        vec3 ambient=mix(vec3(.565,.54,.53),vec3(.764,.773,.79),sky);
        vec3 color=base*(ambient+key*vec3(.395,.373,.339))+0.014+rim*0.032;
        if (mode==2) {
          vec3 width=${derivatives ? 'max(fwidth(side),vec3(.0001))' : 'vec3(.023)'};
          vec3 edge=smoothstep(vec3(0.0),width*1.05,side);
          color=mix(vec3(.235,.25,.26),color*.53+.435,min(edge.x,min(edge.y,edge.z)));
        }
        gl_FragColor=vec4(color, mode==0 ? paint.a : 1.0);
      }
    `);
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
    gl.useProgram(program);
    const u={};
    for (const name of 'right up eye size shift floorY ground studio sun sunX sunY paper shade mode'.split(' '))
      u[name]=gl.getUniformLocation(program,name);
    const paper=bg.slice(1).match(/../g).map(n=>parseInt(n,16)/255);
    gl.clearColor(...paper,1);
    gl.uniform3fv(u.paper,paper);
    gl.uniform3fv(u.sun,light.eye); gl.uniform3fv(u.sunX,light.right); gl.uniform3fv(u.sunY,light.up);
    gl.uniform1f(u.floorY,mesh.floor);
    const texture=gl.createTexture();
    gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D,texture);
    gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,N,N,0,gl.RGBA,gl.UNSIGNED_BYTE,map);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_S,gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_WRAP_T,gl.CLAMP_TO_EDGE);
    gl.uniform1i(u.studio,0);

    // 16 bytes per corner, with per-face normals for architectural edges.
    const {pos,normal,idx,rgba}=mesh;
    const raw=new ArrayBuffer((idx.length+6)*16);
    const coords=new Int16Array(raw), signed=new Int8Array(raw), bytes=new Uint8Array(raw);
    let firstGlass=6, total=6;
    for (const [i,x,z] of [[0,-1,-1],[1,1,-1],[2,1,1],[3,-1,-1],[4,1,1],[5,-1,1]]) {
      coords[i*8]=x*32767; coords[i*8+2]=z*32767;
    }
    for (let pass=0; pass<2; pass++) {
      for (let j=0; j<mesh.f; j++) {
        const alpha=rgba[4*j+3];
        if (!alpha || (pass===0)!==(alpha===255)) continue;
        for (let k=0; k<3; k++,total++) {
          const a=idx[3*j+k]*3, i=total*16;
          for (let c=0; c<3; c++) {
            coords[total*8+c]=Math.round(pos[a+c]*32767);
            signed[i+6+c]=Math.round(normal[3*j+c]*127);
          }
          bytes[i+9]=k===0 ? 255 : 0;
          bytes[i+10]=k===1 ? 255 : 0;
          for (let c=0; c<4; c++) bytes[i+12+c]=rgba[4*j+c];
        }
      }
      if (!pass) firstGlass=total;
    }
    const vertices=gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER,vertices);
    gl.bufferData(gl.ARRAY_BUFFER,raw,gl.STATIC_DRAW);
    const attributes=[];
    for (const [name,len,type,offset] of [
      ['aPos',3,gl.SHORT,0],['aNormal',3,gl.BYTE,6],['aSide',2,gl.UNSIGNED_BYTE,9],['aColor',4,gl.UNSIGNED_BYTE,12]
    ]) {
      const attr=gl.getAttribLocation(program,name);
      if (attr<0) continue;
      gl.enableVertexAttribArray(attr);
      gl.vertexAttribPointer(attr,len,type,true,16,offset);
      attributes.push(attr);
    }
    gl.blendFunc(gl.SRC_ALPHA,gl.ONE_MINUS_SRC_ALPHA);
    return {
      draw({right,up,eye,cx,cy,scale,mode,shade}) {
        const w=gl.drawingBufferWidth, h=gl.drawingBufferHeight;
        gl.viewport(0,0,w,h);
        gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
        gl.uniform3fv(u.right,right); gl.uniform3fv(u.up,up); gl.uniform3fv(u.eye,eye);
        gl.uniform2f(u.size,2*scale/w,2*scale/h);
        gl.uniform2f(u.shift,2*cx/w-1,1-2*cy/h);
        gl.uniform1i(u.mode,mode);
        if (shade>0) {
          gl.disable(gl.DEPTH_TEST);
          gl.uniform1i(u.ground,1); gl.uniform1f(u.shade,shade);
          gl.drawArrays(gl.TRIANGLES,0,6);
        }
        gl.uniform1i(u.ground,0);
        gl.enable(gl.DEPTH_TEST);
        gl.drawArrays(gl.TRIANGLES,6,(mode ? total : firstGlass)-6);
        if (firstGlass<total && !mode) {
          gl.enable(gl.BLEND); gl.depthMask(false);
          gl.drawArrays(gl.TRIANGLES,firstGlass,total-firstGlass);
          gl.depthMask(true); gl.disable(gl.BLEND);
        }
      },
      dispose() {
        for (const attr of attributes) gl.disableVertexAttribArray(attr);
        gl.bindBuffer(gl.ARRAY_BUFFER,null); gl.bindTexture(gl.TEXTURE_2D,null);
        gl.useProgram(null);
        gl.deleteBuffer(vertices); gl.deleteTexture(texture); gl.deleteProgram(program);
      }
    };
  }
  window.createViewer = function createViewer(canvas, buffer, options={}) {
    const mesh=unpack(buffer);
    const bg=/^#[a-f0-9]{6}$/i.test(options.background) ? options.background : '#efeeea';
    const gl=canvas.getContext('webgl',{antialias:true,alpha:false,powerPreference:'low-power'});
    const map=studio(mesh);
    let renderer=gl ? hardware(gl,mesh,map,bg) : software(canvas,mesh,map,bg);
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)');
    const initialYaw=(options.yaw ?? 32)*DEG;
    const initialPitch=clamp(options.pitch ?? 23,-90,90)*DEG;

    // Keep a constant scale when orbiting. Ease out a little at extreme
    // angles so even the tips of asymmetrical canopies remain inside the view.
    function bounds(yaw,pitch) {
      const {right,up}=basis(yaw,pitch), p=mesh.pos;
      let width=.001, height=.001;
      for (let i=0; i<p.length; i+=3) {
        const x=p[i], y=p[i+1], z=p[i+2];
        width=Math.max(width,Math.abs(dot(x,y,z,right)));
        height=Math.max(height,Math.abs(dot(x,y,z,up)));
      }
      return {width,height};
    }
    const view={yaw:initialYaw,pitch:initialPitch,x:0,y:0,zoom:1,...bounds(initialYaw,initialPitch)};
    let frame=0, then=0, mode=0, rotating=false, lost=false, disposed=false;
    let motion=null, speedX=0, speedY=0;
    const fingers=new Map();
    function invalidate() {
      if (!frame && !disposed && !lost) frame=requestAnimationFrame(render);
    }
    function render(now) {
      frame=0;
      if (disposed || lost) return;
      const cw=canvas.clientWidth, ch=canvas.clientHeight;
      if (!cw || !ch) return;
      const dt=Math.min(.05,Math.max(0,(now-then)/1000));
      then=now;
      if (motion) {
        const t=clamp((now-motion.start)/420,0,1);
        const u=t*t*(3-2*t);
        for (const key in view) view[key]=motion.a[key]+(motion.b[key]-motion.a[key])*u;
        if (t>=1) motion=null;
      } else if (!fingers.size) {
        view.yaw+=((rotating ? .215 : 0)+speedX)*dt;
        view.pitch=clamp(view.pitch+speedY*dt,-PI/2,PI/2);
        const decay=Math.exp(-8*dt);
        speedX*=decay; speedY*=decay;
        if (Math.abs(speedX)+Math.abs(speedY)<.012) speedX=speedY=0;
      }
      const moving=!!(motion || fingers.size || speedX || speedY || rotating);
      const maxPixels=gl ? 5400000 : moving ? 680000 : 2100000;
      const ratio=Math.min(window.devicePixelRatio||1,2,Math.sqrt(maxPixels/(cw*ch)));
      const w=Math.max(1,Math.round(cw*ratio)), h=Math.max(1,Math.round(ch*ratio));
      if (canvas.width!==w) canvas.width=w;
      if (canvas.height!==h) canvas.height=h;
      const {right,up,eye}=basis(view.yaw,view.pitch);
      const ext=bounds(view.yaw,view.pitch);
      const scale=view.zoom*Math.min(.41*w/view.width,.39*h/view.height,.465*w/ext.width,.455*h/ext.height);
      const shade=clamp(eye[1]*7,0,1)*(mode===2?.45:1);
      renderer.draw({right,up,eye,scale,mode,shade,cx:(.5+view.x)*w,cy:(.5+view.y)*h});
      if (motion || (!fingers.size && (rotating || speedX || speedY))) invalidate();
    }
    function stop() {
      speedX=speedY=0;
      motion=null;
    }
    function preset(yaw,pitch) {
      stop();
      const d=yaw-view.yaw;
      const target={yaw:view.yaw+Math.atan2(Math.sin(d),Math.cos(d)),pitch,x:0,y:0,zoom:1,...bounds(yaw,pitch)};
      if (reduced.matches) Object.assign(view,target);
      else motion={a:{...view},b:target,start:performance.now()};
      invalidate();
    }
    function zoom(factor,x=0,y=0) {
      if (!Number.isFinite(factor) || factor<=0) return;
      stop();
      const next=clamp(view.zoom*factor,.4,10);
      view.x=x+(view.x-x)*next/view.zoom;
      view.y=y+(view.y-y)*next/view.zoom;
      view.zoom=next;
      invalidate();
    }
    const handlers=[];
    function on(element,event,fn,config) {
      element.addEventListener(event,fn,config);
      handlers.push(()=>element.removeEventListener(event,fn,config));
    }
    const oldCursor=canvas.style.cursor, oldTouch=canvas.style.touchAction;
    canvas.style.cursor='grab'; canvas.style.touchAction='none';
    on(canvas,'contextmenu',e=>e.preventDefault());
    on(canvas,'wheel',e=>{
      e.preventDefault();
      const r=canvas.getBoundingClientRect();
      const amount=e.deltaY*(e.deltaMode===1 ? 16 : e.deltaMode===2 ? r.height : 1);
      zoom(Math.exp(-clamp(amount,-260,260)*.00165),
        (e.clientX-r.left)/r.width-.5,(e.clientY-r.top)/r.height-.5);
    },{passive:false});
    on(canvas,'pointerdown',e=>{
      if (fingers.size>=2) return;
      stop();
      canvas.setPointerCapture(e.pointerId);
      canvas.style.cursor='grabbing';
      fingers.set(e.pointerId,{x:e.clientX,y:e.clientY,pan:e.button!==0 || e.shiftKey,time:e.timeStamp});
    });
    on(canvas,'pointermove',e=>{
      const p=fingers.get(e.pointerId);
      if (!p) return;
      const dx=e.clientX-p.x, dy=e.clientY-p.y;
      const w=canvas.clientWidth, h=canvas.clientHeight;
      if (fingers.size===2) {
        const b=Array.from(fingers.values()).find(point=>point!==p);
        const r=canvas.getBoundingClientRect();
        const length=Math.hypot(p.x-b.x,p.y-b.y);
        if (length>6) zoom(Math.hypot(e.clientX-b.x,e.clientY-b.y)/length,
          ((p.x+b.x)/2-r.left)/w-.5,((p.y+b.y)/2-r.top)/h-.5);
        view.x+=dx/(2*w); view.y+=dy/(2*h);
      } else if (p.pan || e.shiftKey) {
        view.x+=dx/w; view.y+=dy/h; speedX=speedY=0;
      } else {
        const k=PI/Math.max(250,Math.min(w,h));
        view.yaw-=k*dx;
        view.pitch=clamp(view.pitch+k*dy,-PI/2,PI/2);
        if (!reduced.matches) {
          const rate=k*1000/Math.max(8,e.timeStamp-p.time);
          speedX=.6*speedX-.4*clamp(dx*rate,-3,3);
          speedY=.6*speedY+.4*clamp(dy*rate,-2,2);
        }
      }
      p.x=e.clientX; p.y=e.clientY; p.time=e.timeStamp;
      invalidate();
    });
    function release(e) {
      const p=fingers.get(e.pointerId);
      if (!p) return;
      if (e.timeStamp-p.time>65 || e.type!=='pointerup') speedX=speedY=0;
      fingers.delete(e.pointerId);
      if (!fingers.size) canvas.style.cursor='grab';
      invalidate();
    }
    for (const event of ['pointerup','pointercancel','lostpointercapture']) on(canvas,event,release);
    if (gl) {
      on(canvas,'webglcontextlost',e=>{ e.preventDefault(); lost=true; });
      on(canvas,'webglcontextrestored',()=>{
        renderer=hardware(gl,mesh,map,bg);
        lost=false; invalidate();
      });
    }
    const resize=new ResizeObserver(invalidate);
    resize.observe(canvas);
    on(window,'resize',invalidate);
    invalidate();
    return {
      reset() { preset(initialYaw,initialPitch); },
      plan() { preset(0,PI/2); },
      front() { preset(0,0); },
      zoom(factor) { zoom(factor); },
      spin(enabled) { rotating=!!enabled; then=performance.now(); invalidate(); },
      mode(style) { mode=style==='clay' ? 1 : style==='wire' ? 2 : 0; invalidate(); },
      dispose() {
        if (disposed) return;
        disposed=true;
        cancelAnimationFrame(frame);
        resize.disconnect();
        handlers.forEach(remove=>remove());
        for (const id of fingers.keys()) {
          if (canvas.hasPointerCapture(id)) canvas.releasePointerCapture(id);
        }
        fingers.clear();
        canvas.style.touchAction=oldTouch; canvas.style.cursor=oldCursor;
        renderer.dispose();
      }
    };
  };
})();
