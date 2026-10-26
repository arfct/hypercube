// The page's isometric renderer (index.html, FIG. 01 to FIG. 05), extracted unchanged except for
// the three additions marked below: view(), size(), and flush() clearing its queue, so one Iso
// serves every frame of the game. Keep this in step with the page's script.
export var C={BG:'#16161D',LEFT:'#1C1C26',TOP:'#232330',GRID:'#2C2C3C',LAV:'#B7B7FF',CYAN:'#6FE3E0',PEACH:'#FFC79A',PINK:'#FFB7D5',FLAG:'#C6FF00'};
/* A piece's top is a height field over its cell, in one of four kinds: box (flat), slope,
   corner (outer) and inner (inverted corner). dir names the low side or sides. The profile is
   straight, convex or concave; corners sweep it round a vertex, so a convex corner is the
   Block Builder's sphere octant and a straight one its quarter cone. Curves are sampled at
   equal angles so neighbouring facets differ by 90/CURVE_STEPS degrees. */
var CURVE_STEPS=8, CREASE_COS=Math.cos(25*Math.PI/180), CONTOUR_COS=Math.cos(Math.PI/180);
var PROFILES={
  straight:{height:function(t){return 1-t;},samples:function(){return [0,1];}},
  convex:{height:function(t){return Math.sqrt(Math.max(0,1-t*t));},
          samples:function(){return angleSamples(function(a){return Math.sin(a);});}},
  concave:{height:function(t){return 1-Math.sqrt(Math.max(0,1-(1-t)*(1-t)));},
           samples:function(){return angleSamples(function(a){return 1-Math.cos(a);});}}
};
function angleSamples(f){var out=[];for(var k=0;k<=CURVE_STEPS;k++)out.push(f(k/CURVE_STEPS*Math.PI/2));out[CURVE_STEPS]=1;return out;}
var shapeCache={};
/* Returns the top surface as polygons in unit cell coordinates [fx, fy, h]. Each polygon lists
   which of its edges are contour lines: hairlines that show a curve's shape. */
export function topSurface(kind,dir,profileName){
  var key=kind+dir+profileName; if(shapeCache[key]) return shapeCache[key];
  var prof=PROFILES[profileName||'straight'], g=prof.height;
  var ex=/E/.test(dir)?1:/W/.test(dir)?-1:0, ey=/S/.test(dir)?1:/N/.test(dir)?-1:0;
  var polys=[];
  if(kind==='box'){
    polys.push({pts:[[0,0,1],[1,0,1],[1,1,1],[0,1,1]],contour:[0,0,0,0]});
  }else if(kind==='slope'){
    var ts=prof.samples(), n=ts.length-1;
    var at=function(t,s){var h=g(t);return ex?[ex>0?t:1-t,s,h]:[s,ey>0?t:1-t,h];};
    for(var i=0;i<n;i++){
      polys.push({pts:[at(ts[i],0),at(ts[i+1],0),at(ts[i+1],1),at(ts[i],1)],
                  contour:[0,(i+1)%2===0&&i+1<n,0,i%2===0&&i>0]});
    }
  }else{
    // corner: profile runs out from the high vertex; inner: in from the low vertex
    var outer=kind==='corner', rs=prof.samples(), nr=rs.length===2?CURVE_STEPS:rs.length-1;
    if(rs.length===2){rs=[];for(var q=0;q<=nr;q++)rs.push(q/nr);}
    var cell=function(u,v,h){return [ex>0?u:1-u, ey>0?v:1-v, h];};
    var polar=function(r,a){
      return outer?cell(r*Math.cos(a),r*Math.sin(a),g(r))
                  :cell(1-r*Math.cos(a),1-r*Math.sin(a),g(1-r));
    };
    var na=CURVE_STEPS;
    for(var k=0;k<nr;k++)for(var m=0;m<na;m++){
      var a0=m/na*Math.PI/2, a1=(m+1)/na*Math.PI/2;
      polys.push({pts:[polar(rs[k],a0),polar(rs[k+1],a0),polar(rs[k+1],a1),polar(rs[k],a1)],
                  contour:[m%2===0&&m>0,(k+1)%2===0&&k+1<nr,(m+1)%2===0&&m+1<na,k%2===0&&k>0]});
    }
    var rest=[];
    for(m=0;m<=na;m++) rest.push(polar(1,m/na*Math.PI/2));
    rest.push(outer?cell(1,1,g(1)):cell(0,0,g(0)));
    polys.push({pts:rest,contour:rest.map(function(){return 0;})});
  }
  return (shapeCache[key]=polys);
}
export function Iso(canvas,W,H,TW,TH,ZH,OX,OY){
  var dpr=Math.min(window.devicePixelRatio||1,2);
  canvas.width=W*dpr; canvas.height=H*dpr;
  var ctx=canvas.getContext('2d'); ctx.setTransform(dpr,0,0,dpr,0,0);
  var items=[], VIEW=[1,1,TH/ZH];
  function P(x,y,z){return [OX+(x-y)*TW/2, OY+(x+y)*TH/2-z*ZH];}
  /* Added for the game: the same renderer serves every frame, so the camera can move and
     the canvas can be resized without rebuilding the closure. */
  function view(tw,th,zh,ox,oy){TW=tw;TH=th;ZH=zh;OX=ox;OY=oy;VIEW=[1,1,TH/ZH];}
  function size(w,h){W=w;H=h;dpr=Math.min(window.devicePixelRatio||1,2);canvas.width=W*dpr;canvas.height=H*dpr;ctx.setTransform(dpr,0,0,dpr,0,0);}
  function stroke(w,c){ctx.lineJoin='round';ctx.strokeStyle=c;ctx.lineWidth=w+3;ctx.globalAlpha=.16;ctx.stroke();ctx.globalAlpha=1;ctx.lineWidth=w;ctx.stroke();}
  function poly(pts,fill,c,w,dash){
    ctx.beginPath();
    for(var i=0;i<pts.length;i++){ if(i) ctx.lineTo(pts[i][0],pts[i][1]); else ctx.moveTo(pts[i][0],pts[i][1]); }
    ctx.closePath();
    if(fill){ctx.fillStyle=fill;ctx.fill();}
    if(c){ctx.setLineDash(dash||[]);stroke(w||1,c);ctx.setLineDash([]);}
  }
  function add(key,fn){items.push({k:key,f:fn});}
  function dot(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2];}
  function newell(pts){
    var n=[0,0,0];
    for(var i=0;i<pts.length;i++){var a=pts[i],b=pts[(i+1)%pts.length];
      n[0]+=(a[1]-b[1])*(a[2]+b[2]);n[1]+=(a[2]-b[2])*(a[0]+b[0]);n[2]+=(a[0]-b[0])*(a[1]+b[1]);}
    var l=Math.sqrt(dot(n,n)); return l<1e-9?null:[n[0]/l,n[1]/l,n[2]/l];
  }
  function shade(n){return n[2]>=0.6?C.TOP:n[1]>n[0]?C.LEFT:C.BG;}
  /* Turns a top surface into a closed solid: walls rise from the cell floor to wherever the
     surface meets each side, using the surface's own boundary points so edges are shared. */
  function solid(top){
    var faces=top.map(function(p){return {pts:p.pts,contour:p.contour,out:[0,0,1]};});
    var sides=[[0,0,[-1,0,0]],[0,1,[1,0,0]],[1,0,[0,-1,0]],[1,1,[0,1,0]]];
    sides.forEach(function(sd){
      var axis=sd[0], val=sd[1], other=1-axis, seen={}, edge=[];
      top.forEach(function(p){p.pts.forEach(function(q){
        if(Math.abs(q[axis]-val)<1e-6){var k=q[other].toFixed(6); if(!seen[k]){seen[k]=1;edge.push(q);}}
      });});
      edge.sort(function(a,b){return a[other]-b[other];});
      var lo=[0,0,0],hi=[0,0,0]; lo[axis]=hi[axis]=val; hi[other]=1;
      var pts=[lo,hi].concat(edge.slice().reverse());
      faces.push({pts:pts,contour:pts.map(function(){return 0;}),out:sd[2]});
    });
    faces.push({pts:[[0,0,0],[0,1,0],[1,1,0],[1,0,0]],contour:[0,0,0,0],out:[0,0,-1]});
    return faces;
  }
  function piece(x,y,z,w,d,h,top,c,frame){
    add(x+y+z,function(){
      var faces=[], edges={}, edgeList=[];
      solid(top).forEach(function(f){
        var pts=f.pts.map(function(q){return [x+q[0]*w,y+q[1]*d,z+q[2]*h];});
        var n=newell(pts); if(!n) return;
        if(dot(n,f.out)<0) n=[-n[0],-n[1],-n[2]];
        var cen=[0,0,0]; pts.forEach(function(q){cen[0]+=q[0];cen[1]+=q[1];cen[2]+=q[2];});
        var face={pts:pts,n:n,front:dot(n,VIEW)>1e-9,depth:dot(cen,VIEW)/pts.length,own:[]};
        faces.push(face);
        for(var i=0;i<pts.length;i++){
          var a=pts[i],b=pts[(i+1)%pts.length], ka=a.map(function(v){return v.toFixed(5);}).join(), kb=b.map(function(v){return v.toFixed(5);}).join();
          if(ka===kb) continue;
          var key=ka<kb?ka+'|'+kb:kb+'|'+ka, e=edges[key];
          if(!e){e=edges[key]={a:a,b:b,faces:[],contour:false};edgeList.push(e);}
          e.faces.push(face); if(f.contour[i]) e.contour=true;
        }
      });
      var front=faces.filter(function(f){return f.front;}).sort(function(p,q){return p.depth-q.depth;});
      front.forEach(function(f,i){f.order=i;});
      edgeList.forEach(function(e){
        var fr=e.faces.filter(function(f){return f.front;}); if(!fr.length) return;
        var kind='line';
        if(fr.length===2&&e.faces.length===2){
          var cos=dot(fr[0].n,fr[1].n);
          kind=cos<CREASE_COS?'line':(e.contour&&cos<CONTOUR_COS&&!frame)?'contour':null;
        }
        if(!kind) return;
        var owner=fr.reduce(function(p,q){return q.order>p.order?q:p;});
        owner.own.push({a:P(e.a[0],e.a[1],e.a[2]),b:P(e.b[0],e.b[1],e.b[2]),kind:kind});
      });
      front.forEach(function(f){
        if(!frame) poly(f.pts.map(function(q){return P(q[0],q[1],q[2]);}),shade(f.n));
        ['line','contour'].forEach(function(kind){
          var segs=f.own.filter(function(s){return s.kind===kind;}); if(!segs.length) return;
          // Chain touching segments so dashes and glow run continuously round corners.
          var last=null; ctx.beginPath(); segs.forEach(function(s){
            var a=s.a,b=s.b; if(last&&Math.abs(last[0]-b[0])+Math.abs(last[1]-b[1])<0.01){a=s.b;b=s.a;}
            if(!last||Math.abs(last[0]-a[0])+Math.abs(last[1]-a[1])>=0.01) ctx.moveTo(a[0],a[1]);
            ctx.lineTo(b[0],b[1]); last=b;});
          if(kind==='line'){ctx.setLineDash(frame?[4,3]:[]);stroke(1,c);ctx.setLineDash([]);}
          else{ctx.strokeStyle=c;ctx.lineWidth=1;ctx.globalAlpha=.35;ctx.stroke();ctx.globalAlpha=1;}
        });
      });
    });
  }
  function box(x,y,z,w,d,h,c,frame){piece(x,y,z,w,d,h,topSurface('box','',''),c,frame);}
  function cube(x,y,z,c,frame,s){s=s||1;box(x,y,z,s,s,s,c,frame);}
  function slope(x,y,z,dir,c,s,frame,profile){s=s||1;piece(x,y,z,s,s,s,topSurface('slope',dir,profile||'straight'),c,frame);}
  function corner(x,y,z,dir,c,s,frame,profile){s=s||1;piece(x,y,z,s,s,s,topSurface('corner',dir,profile||'straight'),c,frame);}
  function inner(x,y,z,dir,c,s,frame,profile){s=s||1;piece(x,y,z,s,s,s,topSurface('inner',dir,profile||'straight'),c,frame);}
  /* A body: a planet, moon or star is one cube standing on its point, projected with the
     same P() as everything else. Its body diagonal is vertical, so the bottom vertex rests on
     the ground plane at (x, y) and the top vertex is straight above. side is in cells; phi
     turns it about the axis. Faces are culled and sorted against VIEW like any piece. ring
     draws a square round the midline, back half behind the body, front half in front. */
  function body(x,y,z,side,c,ring,phi){
    phi=(phi===undefined?45:phi)*Math.PI/180;
    var base=[[1/Math.SQRT2,1/Math.sqrt(6),1/Math.sqrt(3)],[-1/Math.SQRT2,1/Math.sqrt(6),1/Math.sqrt(3)],[0,-2/Math.sqrt(6),1/Math.sqrt(3)]];
    var e=base.map(function(v){return [(v[0]*Math.cos(phi)-v[1]*Math.sin(phi))*side,(v[0]*Math.sin(phi)+v[1]*Math.cos(phi))*side,v[2]*side];});
    var h=side*Math.sqrt(3)/2, cen=[x,y,z+h], rr=side*0.8;
    add(x+y+z+h,function(){
      if(ring){poly([P(cen[0]-rr,cen[1]-rr,cen[2]),P(cen[0]+rr,cen[1]-rr,cen[2])],null,C.PINK,1);poly([P(cen[0]-rr,cen[1]-rr,cen[2]),P(cen[0]-rr,cen[1]+rr,cen[2])],null,C.PINK,1);}
      var faces=[];
      for(var i=0;i<3;i++)for(var sg=1;sg>=-1;sg-=2){
        var j=(i+1)%3,k=(i+2)%3, n=[sg*e[i][0]/side,sg*e[i][1]/side,sg*e[i][2]/side];
        if(dot(n,VIEW)<=0) continue;
        var fc=[cen[0]+sg*e[i][0]/2,cen[1]+sg*e[i][1]/2,cen[2]+sg*e[i][2]/2];
        var pts=[[-1,-1],[1,-1],[1,1],[-1,1]].map(function(ab){return [0,1,2].map(function(d){return fc[d]+ab[0]*e[j][d]/2+ab[1]*e[k][d]/2;});});
        faces.push({n:n,pts:pts,depth:dot(fc,VIEW)});
      }
      faces.sort(function(a,b){return a.depth-b.depth;});
      faces.forEach(function(f){poly(f.pts.map(function(q){return P(q[0],q[1],q[2]);}),shade(f.n),c,1);});
      if(ring){poly([P(cen[0]+rr,cen[1]-rr,cen[2]),P(cen[0]+rr,cen[1]+rr,cen[2])],null,C.PINK,1);poly([P(cen[0]-rr,cen[1]+rr,cen[2]),P(cen[0]+rr,cen[1]+rr,cen[2])],null,C.PINK,1);}
    });
  }
  function flag(x,y,z){
    add(x+y+z+6,function(){
      var p=P(x,y,z);
      ctx.strokeStyle=C.FLAG;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(p[0],p[1]);ctx.lineTo(p[0],p[1]-18);ctx.stroke();
      ctx.fillStyle=C.FLAG;ctx.beginPath();ctx.moveTo(p[0],p[1]-18);ctx.lineTo(p[0]+14,p[1]-13);ctx.lineTo(p[0],p[1]-8);ctx.closePath();ctx.fill();
    });
  }
  function grid(n){
    ctx.strokeStyle=C.GRID;ctx.lineWidth=1;
    for(var i=-n;i<=n;i++){
      var a=P(i,-n,0),b=P(i,n,0),c=P(-n,i,0),d=P(n,i,0);
      ctx.beginPath();ctx.moveTo(a[0],a[1]);ctx.lineTo(b[0],b[1]);ctx.moveTo(c[0],c[1]);ctx.lineTo(d[0],d[1]);ctx.stroke();
    }
  }
  function path(pts,c,w){poly(pts,null,c,w);}
  function trail(pts,c){ctx.setLineDash([2,6]);ctx.strokeStyle=c;ctx.lineWidth=1;ctx.beginPath();for(var i=0;i<pts.length;i++){if(i)ctx.lineTo(pts[i][0],pts[i][1]);else ctx.moveTo(pts[i][0],pts[i][1]);}ctx.stroke();ctx.setLineDash([]);}
  /* A ship: three full-height cube layers. Layer 1 foundation (thrusters live here),
     layer 2 interior rooms with back walls, layer 3 roof. open lifts the roof as frames. */
  function ship(ox,oy,z,s,open){
    s=s||1; var L=C.LAV, lift=open?2.4*s:0;
    var cells=[[0,1],[1,1],[2,1],[3,1],[4,1],[2,0],[3,0],[2,2],[3,2],[1,0],[1,2],[4,0]];
    var rooms={'0,1':['eng',C.PEACH],'1,1':['pas',L],'2,1':['cpt',C.CYAN],'3,1':['pas',L],'4,1':['scn',C.CYAN],
               '2,0':['hld',C.PEACH],'3,0':['hld',C.PEACH],'2,2':['hld',C.PEACH],'3,2':['hld',C.PEACH],
               '1,0':['eng',C.PEACH],'1,2':['eng',C.PEACH],'4,0':['gun',C.CYAN]};
    function cx(i){return ox+i*s;} function cy(j){return oy+j*s;}
    for(var n=0;n<cells.length;n++){ var i=cells[n][0],j=cells[n][1];
      if((i===1&&j===0)||(i===1&&j===2)) slope(cx(i),cy(j),z,'W',C.PEACH,s); else cube(cx(i),cy(j),z,L,false,s); }
    slope(cx(5),cy(1),z,'E',L,s,false,'convex');
    var z2=z+s;
    if(open){
      for(n=0;n<cells.length;n++){ i=cells[n][0];j=cells[n][1]; var r=rooms[i+','+j];
        box(cx(i),cy(j),z2,s,s,0.06*s,r[1]);
        var west=rooms[(i-1)+','+j], north=rooms[i+','+(j-1)];
        if(!west||west[0]!==r[0]) box(cx(i),cy(j),z2,0.14*s,s,0.85*s,r[1]);
        if(!north||north[0]!==r[0]) box(cx(i),cy(j),z2,s,0.14*s,0.85*s,r[1]);
      }
    }else{
      for(n=0;n<cells.length;n++) cube(cx(cells[n][0]),cy(cells[n][1]),z2,L,false,s);
    }
    cube(cx(5),cy(1),z2,L,false,s);
    var z3=z2+s+lift;
    for(n=0;n<cells.length;n++){ i=cells[n][0];j=cells[n][1];
      var c=(i===2&&j===1)||(i===4&&j===0)?C.CYAN:L;
      if(i===1&&(j===0||j===2)) slope(cx(i),cy(j),z3,'W',L,s,open); else cube(cx(i),cy(j),z3,c,open,s); }
    slope(cx(5),cy(1),z3,'E',L,s,open,'convex');
    return cells.length*3+3;
  }
  function clear(){ctx.fillStyle=C.BG;ctx.fillRect(0,0,W,H);}
  function flush(){items.sort(function(a,b){return a.k-b.k;});for(var i=0;i<items.length;i++)items[i].f();var n=items.length;items=[];return n;}
  return {P:P,box:box,cube:cube,slope:slope,corner:corner,inner:inner,body:body,flag:flag,grid:grid,path:path,trail:trail,ship:ship,clear:clear,flush:flush,add:add,poly:poly,view:view,size:size,ctx:ctx};
}
