"""Parametric concept CAD. Millimetres. Run with Python + CadQuery 2.x and trimesh.
All device envelopes are provisional; do not fabricate without fit/stability checks.
Coordinate system X across printer, Y rearwards, Z upwards.
"""
import cadquery as cq
from pathlib import Path
import math, json, trimesh
import numpy as np
ROOT=Path(__file__).resolve().parents[1]
# Nominal printer from previous project profile; all other envelopes are assumptions.
P=dict(printer_w=182,printer_d=99,printer_h=87,pi_h=108,pi_d=76,pi_t=34,screen_w=245,screen_h=155,screen_t=12,mic_d=12,mic_l=30,clearance=2,base_h=8,base_d=146,printer_base_w=204,side_w=66,tilt=15)
# Keep printer footprint main base. Adjust dimensions and derived mounting positions after measuring.
W=P['printer_base_w']; D=P['base_d']; S=P['side_w']; H=P['base_h']; pw=P['printer_w']; pd=P['printer_d']; ph=P['printer_h']; pi_t=P['pi_t']; pi_d=P['pi_d']; pi_h=P['pi_h']; sw=P['screen_w']; sh=P['screen_h']; st=P['screen_t']; theta=P['tilt']; a=math.radians(theta)
px=(W-pw)/2; py=12; qx=W+(S-pi_t)/2; qy=39; qz=H+4
# 2D-rounded planar solid, no unsupported hulls; radius applies to vertical edges.
def box(x,y,z,dx,dy,dz,r=0):
 s=cq.Workplane('XY').box(dx,dy,dz,centered=(False,False,False)).translate((x,y,z))
 if r: s=s.edges('|Z').fillet(min(r,dx/2-.05,dy/2-.05))
 return s

def hole(s,x,y,d=4.5,z=-5,h=30):return s.cut(cq.Workplane('XY').center(x,y).circle(d/2).extrude(h).translate((0,0,z)))
def slot(s,x,y,length=13,width=4.5,z=-5,h=30,angle=0):return s.cut(cq.Workplane('XY').center(x,y).slot2D(length,width,angle).extrude(h).translate((0,0,z)))
def union(parts):
 s=parts[0]
 for p in parts[1:]:s=s.union(p)
 return s
# Main base: opening under centre printer vent; broad front and rear strips support nominal feet.
main=box(0,0,0,W,D,H,4).cut(box(23,30,-1,W-46,65,H+2,5))
# rear paper path stays open above base; base attachment holes at rear corners and seam.
for x in [16,W-16]:
 for y in [127,139]:main=hole(main,x,y)
for y in [7,139]:main=hole(main,W-8,y)
# removable side base connected by two bridge plates
side=box(W,0,0,S,D,H,4).cut(box(W+12,45,-1,S-24,67,H+2,4))
for y in [7,139]:side=hole(side,W+8,y)
for x in [W+8,W+S-8]:
 for y in [33,123]:side=hole(side,x,y)
for x in [W+S/2-10,W+S/2+10]:side=slot(side,x,18,12,4.5,angle=90)
side=hole(side,W+S/2-8,137,d=3.5)
# bridge centered on seam, two holes match both bases
bridge=box(-16,-5,0,32,10,4,2)
for x in [-8,8]:bridge=hole(bridge,x,0)
# Pi cradle: open bottom, short front/rear stops, open broad faces and sides except retention rails.
# Mounting ears at x=W+8 and W+S-8, y=33 and 123.
cl=union([box(W+3,28,H,S-6,14,4,2),box(W+3,116,H,S-6,14,4,2),box(W+3,40,H,7,78,4,1),box(W+S-10,40,H,7,78,4,1),box(qx-3,30,H,pi_t+6,7,10,1),box(qx-3,117,H,pi_t+6,7,10,1),box(qx-5,39,H,5,12,62,1),box(qx+pi_t,39,H,5,12,62,1),box(qx-5,105,H,5,12,62,1),box(qx+pi_t,105,H,5,12,62,1),box(qx-5,48,H,5,60,8,1),box(qx+pi_t,48,H,5,60,8,1)])
for x in [W+8,W+S-8]:
 for y in [33,123]:cl=hole(cl,x,y,z=H-1,h=12)
# Retention strap slots through the four corner pillars; routing must be verified against actual ports and vents.
for xx in [qx-2.5,qx+pi_t+2.5]:
 for yy in [45,111]:
  cl=cl.cut(box(xx-4,yy-3,H+48,8,6,6,.5))
# Mic bracket: short adjustable saddle, intended for compact capsule module; cable route rearward.
mic=box(-16,-12,0,32,24,4,3)
for x in [-15+5,15-5]:mic=slot(mic,x,0,10,4.5,angle=90)
# cradle on front of side plate, C opening towards rear, capsule rests with grille exposed
mic=mic.union(box(-8,-9,3,16,14,8,2).cut(cq.Workplane('XY').center(0,0).circle((P['mic_d']+1)/2).extrude(12).translate((0,0,3))).cut(box(-5,0,3,10,9,10)))
# fixed tablet support towers, mount to rear rail. One part repeated. Tilt at 15 degrees from vertical.
# rear y between 120 and 146; z above printer; 2 bolts vertical through foot.
tower=box(-10,120,H,20,26,6,2).union(box(-10,130,H+5,20,12,103,2))
# gusset grows backwards from front edge (triangle extruded X); no contact with printer.
gus=cq.Workplane('YZ').polyline([(121,H+5),(131,H+5),(131,H+47)]).close().extrude(20).translate((-10,0,0))
tower=tower.union(gus)
for y in [127,139]:tower=hole(tower,0,y,z=H-1,h=8)
# M4 horizontal bolt holes for separate inclined screen arms, from back to front
for z in [91,103]:tower=tower.cut(cq.Workplane('XZ').center(0,z).circle(2.25).extrude(20,both=True).translate((0,136,0)))
# tablet arms: lower mount flange against tower, rear backing support runs along display tilt.
# frame local axes X, Y depth, Z up; rotation about X negative => top moves toward rear.
# arm plate includes overlapping foot around z=86, angle fixed; two screw slots in foot.
arm=box(-10,0,0,20,6,30,1)
for z in [6,18]:arm=arm.cut(cq.Workplane('XZ').center(0,z).circle(2.25).extrude(12,both=True).translate((0,3,0)))
# angled back strip starts at arm top. actual tablet support plane and strap channels
back=box(-10,-5,0,20,6,sh+24,1).rotate((0,0,0),(1,0,0),-theta).translate((0,5,22))
# lower shelf, with small front lip, no screws in original tablet. padded contact only.
shelf=union([box(-15,-st-9,13,30,st+13,4,1),box(-15,-st-9,16,30,2,7,.7)]).rotate((0,0,0),(1,0,0),-theta).translate((0,5,22))
arm=union([arm,back,shelf])
# strap slots cut through backing strip; strap wraps tablet rear edges, not display area; measured attachment required.
for zz in [sh+2,51]:
 cut=box(-6,-8,zz,12,13,4,1).rotate((0,0,0),(1,0,0),-theta).translate((0,5,22));arm=arm.cut(cut)
# Top tablet retention clip: adjustable padded lip, not a screw into the display.
# Mount in inclined arm coordinates. One clip per arm. Nominal screen top = 18+sh.
topz=18+sh
# Cut a vertical adjustment slot through the arm near its upper end.
cut=cq.Workplane('XZ').center(0,topz-2).slot2D(10,4.5,90).extrude(12,both=True).rotate((0,0,0),(1,0,0),-theta).translate((0,5,22))
arm=arm.cut(cut)
# rear flange plus top hook and front lip; gap for pads and bezel, not active display.
topclip=union([box(-12,1,topz-13,24,4,19,1),box(-12,-st-9,topz+1,24,st+14,4,1),box(-12,-st-9,topz-7,24,2,12,.5)])
topclip=topclip.cut(cq.Workplane('XZ').center(0,topz-2).circle(2.25).extrude(12,both=True))
topclip=topclip.rotate((0,0,0),(1,0,0),-theta).translate((0,5,22))
# simple cable clip: screw-mounted open hook.
clip=union([box(-12,-7,0,24,14,4,2),box(-4,-7,3,4,14,12,1),box(-4,-7,12,13,14,3,1)])
clip=hole(clip,-8,0,d=3.5)
# printer corner stops attach by removable straps/adhesive pads, no modification. mount on front strip using holes.
stop=union([box(-9,-7,0,18,12,4,2),box(-9,3,3,18,2,12,0.5)])
stop=hole(stop,0,-2,d=4.5)
for x in [px+12,px+pw-12]:main=hole(main,x,5)
# Elevate base to keep underside vents open and provide rear support for the tablet.
# Mount front feet and side feet with M3 bolts before mounting devices; add rubber pads after measuring.
foot=box(-8,-8,0,16,16,12,2);foot=hole(foot,0,0,d=3.5,z=-1,h=14)
for x,y in [(8,20),(W-8,20)]:main=hole(main,x,y,d=3.5)
for x,y in [(W+S-8,20),(W+S-8,130)]:side=hole(side,x,y,d=3.5)
# Rear stabilizers mount beneath the two tablet tower feet using the same two M4 bolts.
rear=union([box(-10,120,-6,20,73,6,2),box(-10,177,-12,20,16,7,2)])
for y in [127,139]:rear=hole(rear,0,y,d=4.5,z=-7,h=8)
# Main geometry for screen positions. Device envelope remains removable, printer cover not constrained by screw.
parts={'printer_base':main,'pi_side_base':side,'seam_bridge':bridge,'pi_cradle':cl,'small_mic_saddle':mic,'display_tower':tower,'display_arm':arm,'display_top_clip':topclip,'cable_clip':clip,'printer_stop':stop,'support_foot':foot,'rear_stabilizer':rear}
for name,s in parts.items():
 shape=s.val(); assert shape.isValid(),name
 # normalize each printable part to Z=0, center XY for slicer; preserve assembly coordinates in STEP assembly.
 bb=shape.BoundingBox(); norm=s.translate((-(bb.xmin+bb.xmax)/2,-(bb.ymin+bb.ymax)/2,-bb.zmin))
 cq.exporters.export(norm,str(ROOT/'STL'/f'{name}.stl'),tolerance=.08,angularTolerance=.15)
 cq.exporters.export(norm,str(ROOT/'STEP'/f'{name}.step'))
# hardware envelope display lower edge positioned at y=141-ish, z~108; screen tilts rearward.
# Printer is a visual envelope, not CAD intended to manufacture or modify OEM housing.
printer=box(px,py,H,pw,pd,ph,5)
pi=box(qx,qy,qz,pi_t,pi_d,pi_h,2)
# arm foot origin z=85, holes 91 and 103 align tower. y=142? tower rear face y142; arm y142..148; shelf at y147-st-6 and top moves rearward.
ax=[16,W-16]; arm_y=142; arm_z=85
screen=box(-sw/2,-st-6,18,sw,st,sh,3).rotate((0,0,0),(1,0,0),-theta).translate((W/2,arm_y+5,arm_z+22))
mic_env=cq.Workplane('XY').circle(P['mic_d']/2).extrude(P['mic_l']).translate((W+S/2,18,H+4))
assembly=cq.Assembly(name='StickerBox_integrated_PROVISIONAL')
items=[]
def add(name,s,color,hardware=False):
 assembly.add(s,name=name,color=cq.Color(*color)); items.append((name,s,color,hardware))
char=(.19,.21,.23); add('printer_base',main,char);add('side_base',side,char); add('pi_cradle',cl,char)
for i,y in enumerate([7,139]):add('bridge_'+str(i),bridge.translate((W,y,H)),char)
for i,x in enumerate(ax):
 add('tower_'+str(i),tower.translate((x,0,0)),char);add('arm_'+str(i),arm.translate((x,arm_y,arm_z)),char);add('top_clip_'+str(i),topclip.translate((x,arm_y,arm_z)),char)
for i,x in enumerate([px+12,px+pw-12]):add('stop_'+str(i),stop.translate((x,7,H)),char)
add('mic_saddle',mic.translate((W+S/2,18,H)),char)
for i,(x,y) in enumerate([(8,20),(W-8,20),(W+S-8,20),(W+S-8,130)]):add('foot_'+str(i),foot.translate((x,y,-12)),char)
for i,x in enumerate(ax):add('rear_stabilizer_'+str(i),rear.translate((x,0,0)),char)
add('cable_clip',clip.translate((W+S/2,137,H)),char)
add('KNAON_nominal_envelope',printer,(.91,.91,.89),True)
# Visual-only seam and paper outlet based on photographs (not measured).
add('printer_seam_visual',box(px+4,py-.25,H+40,pw-8,.3,2,0),(.38,.38,.38),True)
add('printer_exit_visual',box(px+25,py-.5,H+43,pw-50,.6,5,0),(.12,.12,.12),True)
add('Pi_case_assumed_envelope',pi,(.94,.69,.08),True)
# cosmetic black broad face of Pi, only visualization
add('Pi_vent_face_visual',box(qx+pi_t+.02,qy+3,qz+3,.3,pi_d-6,pi_h-6,0),(.11,.12,.13),True)
add('display_assumed_envelope',screen,(.09,.10,.12),True)
# display facing front (negative Y)
add('display_active_area_visual',box(-sw/2+8,-st-6.5,26,sw-16,.4,sh-16,0).rotate((0,0,0),(1,0,0),-theta).translate((W/2,arm_y+5,arm_z+22)),(.26,.58,.82),True)
add('small_mic_envelope',mic_env,(.09,.10,.12),True)
assembly.save(str(ROOT/'assembly.step'))
# Export GLB (metres) with separate meshes, color and names. Also preview meshes in mm.
scene=trimesh.Scene(); meshes=[]
for name,s,c,hw in items:
 vs,fs=s.val().tessellate(.35); m=trimesh.Trimesh(vertices=[v.toTuple() for v in vs],faces=fs,process=True); m.visual.face_colors=[int(z*255) for z in c]+[255]; meshes.append((name,m.copy(),c,hw)); m.apply_scale(.001);scene.add_geometry(m,node_name=name,geom_name=name)
scene.export(str(ROOT/'assembly.glb'))
# Report printable component bounds and topology.
report=[]
for name in parts:
 m=trimesh.load_mesh(ROOT/'STL'/f'{name}.stl'); dims=np.round(m.extents,2).tolist(); fits=any(all(np.array(dims)[list(p)]<=np.array([220,220,250])) for p in [(0,1,2),(1,0,2),(2,1,0),(1,2,0),(0,2,1),(2,0,1)])
 report.append(dict(part=name,dimensions_mm=dims,watertight=bool(m.is_watertight),components=len(m.split(only_watertight=False)),volume_mm3=round(float(m.volume),1),fits_nominal_bed_some_orientation=bool(fits)))
# Nominal BRep intersections between structural components and device envelope.
checks=[]
for name,device in [('printer',printer),('Pi',pi),('tablet',screen),('mic',mic_env)]:
 for n,ss,c,hw in items:
  if hw: continue
  try:
   v=abs(device.val().intersect(ss.val()).Volume())
   if v>0.1: checks.append({'device':name,'part':n,'intersection_mm3':round(v,2)})
  except Exception as e:checks.append({'device':name,'part':n,'error':str(e)})
(ROOT/'validation.json').write_text(json.dumps({'profile':P,'parts':report,'nominal_device_to_structure_intersections':checks},indent=2))
print('Nominal intersections:',checks)
# Render actual tessellated CAD with a simple orthographic z-buffer; no generative image.
from PIL import Image, ImageDraw, ImageFont
from pathlib import Path
cam=np.array([.50,-.83,.34]);cam/=np.linalg.norm(cam);right=np.cross([0,0,1.],cam);right/=np.linalg.norm(right);up=np.cross(cam,right)
verts=np.vstack([m.vertices for _,m,_,_ in meshes]); center=(verts.min(axis=0)+verts.max(axis=0))/2
uvw=(verts-center)@np.column_stack([right,up,cam]);wid,hei=1500,1280; scale=min((wid-180)/np.ptp(uvw[:,0]),(hei-270)/np.ptp(uvw[:,1])); buf=np.full((hei,wid),-np.inf); img=np.full((hei,wid,3),[248,249,250],dtype=np.uint8)
light=np.array([-.35,-.65,.68]);light/=np.linalg.norm(light)
for name,m,c,hw in meshes:
 v=(m.vertices-center)@np.column_stack([right,up,cam]);v[:,0]=v[:,0]*scale+wid/2;v[:,1]=-v[:,1]*scale+hei/2+20
 for f,n in zip(m.faces,m.face_normals):
  t=v[f];lo=np.maximum(np.floor(t[:,:2].min(axis=0)).astype(int),0);hi=np.minimum(np.ceil(t[:,:2].max(axis=0)).astype(int),[wid-1,hei-1]);x0,y0=lo;x1,y1=hi
  if x1<x0 or y1<y0:continue
  aa=t[1,:2]-t[0,:2];bb=t[2,:2]-t[0,:2];det=aa[0]*bb[1]-aa[1]*bb[0]
  if abs(det)<1e-10:continue
  yy,xx=np.ogrid[y0:y1+1,x0:x1+1];xx=xx+.5-t[0,0];yy=yy+.5-t[0,1];u=(xx*bb[1]-yy*bb[0])/det;w=(aa[0]*yy-aa[1]*xx)/det;z=t[0,2]+u*(t[1,2]-t[0,2])+w*(t[2,2]-t[0,2]);sub=buf[y0:y1+1,x0:x1+1];mask=(u>=-1e-6)&(w>=-1e-6)&(u+w<=1.000001)&(z>sub);sub[mask]=z[mask];shade=.72+.28*max(0,n@light);img[y0:y1+1,x0:x1+1][mask]=np.clip(np.array(c)*shade*255,0,255).astype(np.uint8)
im=Image.fromarray(img);d=ImageDraw.Draw(im);fp='/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf';fb='/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf';d.text((70,45),'SES-Lab  |  Integrated Sticker Box',font=ImageFont.truetype(fb,42),fill='#17212b');d.text((72,105),'CAD assembly • provisional device envelopes • millimetres',font=ImageFont.truetype(fp,25),fill='#495768');d.text((72,hei-78),'Dark: printable assembly   •   White: printer   •   Yellow: Pi case   •   Blue: tablet',font=ImageFont.truetype(fp,24),fill='#495768');im.save(ROOT/'assembly_preview.png')
print(json.dumps(report,indent=2))
