"use strict";
// This public browser-only demonstrator uses the project's reviewed artwork.
// It does not expose the real Pi server, microphone, cloud AI, or printer.
const fixtures=[
["cat",["cat","a cat","kitty","a friendly cat"],["katze","eine katze","kätzchen","eine freundliche katze"],"Friendly cat","Freundliche Katze"],
["flower",["flower","a flower"],["blume","eine blume"],"Flower","Blume"],
["rainbow",["rainbow","a rainbow"],["regenbogen","ein regenbogen"],"Rainbow","Regenbogen"],
["robot",["robot","a friendly robot"],["roboter","ein freundlicher roboter"],"Friendly robot","Freundlicher Roboter"],
["apple",["apple","an apple","happy apple"],["apfel","ein apfel","fröhlicher apfel"],"Happy apple","Fröhlicher Apfel"],
["star",["star","a star"],["stern","ein stern"],"Shining star","Leuchtender Stern"],
["snail",["snail","a snail","garden snail"],["schnecke","eine schnecke","gartenschnecke"],"Garden snail","Gartenschnecke"],
["sailboat",["sailboat","a sailboat","little sailboat"],["segelboot","ein segelboot","kleines segelboot"],"Little sailboat","Kleines Segelboot"],
["balloon",["hot air balloon","a hot air balloon"],["heißluftballon","ein heißluftballon","heissluftballon"],"Hot air balloon","Heißluftballon"]
];
const en={title:"Your idea, as a sticker.",intro:"Try the Sticker Box right here. Choose a picture, make a black-and-white sticker, and simulate printing it.",mode:"Interactive web demo",limit:"Pre-made art · no live AI · no hardware",choose:"Choose your idea",language:"Language",idea:"Type an idea from the picture library",make:"Make sticker",pick:"Or pick one of these nine pictures:",privacy:"No microphone is requested, and your typed idea stays in this browser. Only the reviewed pictures below are available.",preview:"Sticker preview",empty:"Choose a picture to see your sticker.",print:"Simulate print",pdf:"Download label PDF",reset:"Start over",hardware:"From the screen to the lab",hardwareText:"The planned physical machine combines a Raspberry Pi, microphone, touchscreen and thermal printer. The CAD is digitally checked, but the actual hardware is still awaiting assembly and testing.",model:"3D model file ↗",progress:"Full project progress ↗",footer:"Public research demonstration · adult-supervised prototype · no tracking or AI API calls by the demo.",invalid:"That idea is not in the reviewed picture library. Please choose one of the nine pictures.",ready:"Your pre-made picture is ready. This is not a newly generated AI image.",printing:"Virtual print complete. No physical printer was contacted. You can download the label PDF.",loading:"Preparing the reviewed picture…",failed:"The picture could not be loaded. Please try again.",downloaded:"Label PDF prepared in your browser."};
const de={title:"Deine Idee als Sticker.",intro:"Probiere die Sticker Box hier aus. Wähle ein Bild, erstelle einen Schwarz-Weiß-Sticker und simuliere den Druck.",mode:"Interaktive Web-Demo",limit:"Vorlagen · keine Live-KI · keine Hardware",choose:"Wähle deine Idee",language:"Sprache",idea:"Tippe eine Idee aus der Bildersammlung",make:"Sticker erstellen",pick:"Oder wähle eines dieser neun Bilder:",privacy:"Kein Mikrofonzugriff. Deine Eingabe bleibt im Browser. Nur die geprüften Vorlagen sind verfügbar.",preview:"Sticker-Vorschau",empty:"Wähle ein Bild für deine Vorschau.",print:"Druck simulieren",pdf:"Etikett-PDF speichern",reset:"Neu beginnen",hardware:"Vom Bildschirm ins Labor",hardwareText:"Das geplante Gerät verbindet Raspberry Pi, Mikrofon, Touchscreen und Thermodrucker. Das CAD-Modell ist digital geprüft; der Aufbau und die Hardwaretests stehen noch aus.",model:"3D-Modelldatei ↗",progress:"Projektfortschritt ↗",footer:"Öffentliche Forschungsdemo · beaufsichtigter Prototyp · keine Analyse- oder KI-API-Aufrufe durch die Demo.",invalid:"Diese Idee ist nicht in der geprüften Sammlung. Wähle eines der neun Bilder.",ready:"Deine Vorlage ist bereit. Das Bild wurde nicht neu durch KI erzeugt.",printing:"Drucksimulation fertig. Kein echter Drucker wurde angesprochen. Du kannst das PDF speichern.",loading:"Geprüftes Bild wird vorbereitet …",failed:"Das Bild konnte nicht geladen werden. Versuche es erneut.",downloaded:"Etikett-PDF im Browser erstellt."};
const el=id=>document.getElementById(id);
let locale="en",selected=null,sequence=0,packed=null,printed=false;
const t=key=>(locale==="de"?de:en)[key];
const norm=s=>s.normalize("NFKC").toLowerCase().normalize("NFD").replace(/\p{Diacritic}/gu,"").replace(/[^\p{L}\p{N}\s]/gu," ").replace(/\s+/g," ").trim();
const phrase=f=>f[locale==="en"?1:2][1]||f[locale==="en"?1:2][0];
const name=f=>f[locale==="en"?3:4];
const path=f=>"demo-assets/"+f[0]+".svg";
function message(key,error=false){el("message").textContent=key?t(key):"";el("message").classList.toggle("error",error);}
function buttons(){el("simulate").disabled=!packed||printed;el("pdf").disabled=!packed;}
function clearPreview(){sequence++;packed=null;selected=null;printed=false;el("label").hidden=true;el("empty").hidden=false;el("picture-name").textContent="—";buttons();document.querySelectorAll(".choice").forEach(b=>b.setAttribute("aria-pressed","false"));}
function renderLanguage(){
 document.documentElement.lang=locale;document.querySelectorAll("[data-i]").forEach(node=>node.textContent=t(node.dataset.i));el("idea").placeholder=locale==="en"?"a cat":"eine Katze";el("idea").value="";
 const holder=el("choices");holder.replaceChildren();
 for(const f of fixtures){const b=document.createElement("button");b.type="button";b.className="choice";b.dataset.fixture=f[0];b.setAttribute("aria-pressed","false");const image=document.createElement("img");image.src=path(f);image.alt="";const label=document.createElement("span");label.textContent=name(f);b.append(image,label);b.addEventListener("click",()=>{el("idea").value=phrase(f);show(f);});holder.append(b);}
 clearPreview();message(null);
}
async function show(f){
 clearPreview();const ticket=sequence;selected=f;message("loading");
 try{
 const image=new Image();image.src=path(f);await image.decode();if(ticket!==sequence)return;
 const canvas=el("label"),ctx=canvas.getContext("2d",{willReadFrequently:true});if(!ctx)throw Error("canvas unavailable");
 ctx.fillStyle="white";ctx.fillRect(0,0,400,400);
 const scale=352/Math.max(image.naturalWidth,image.naturalHeight),w=image.naturalWidth*scale,h=image.naturalHeight*scale;
 ctx.drawImage(image,(400-w)/2,(400-h)/2,w,h);
 const pixels=ctx.getImageData(0,0,400,400),bits=new Uint8Array(20000).fill(255);let ink=0;
 for(let p=0;p<160000;p++){let k=p*4;const black=(77*pixels.data[k]+150*pixels.data[k+1]+29*pixels.data[k+2])<128*256;
 const tone=black?0:255;pixels.data[k]=pixels.data[k+1]=pixels.data[k+2]=tone;pixels.data[k+3]=255;
 if(black){bits[p>>3]&=~(128>>(p&7));ink++;}}
 if(ink<10||ink>160000/2)throw Error("coverage");ctx.putImageData(pixels,0,0);
 packed=bits;el("empty").hidden=true;canvas.hidden=false;el("picture-name").textContent=name(f);document.querySelectorAll(".choice").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.fixture===f[0])));buttons();message("ready");
 }catch{if(ticket===sequence){clearPreview();message("failed",true);}}
}
// One uncompressed 1-bit image, one 50 mm square PDF page. No browser print
// dialog or physical print call. This browser encoder is separate from the Pi.
function pdfBlob(bits){
 const enc=new TextEncoder(),parts=[],offsets=[0];let pos=0;
 const add=v=>{const bytes=typeof v==="string"?enc.encode(v):v;parts.push(bytes);pos+=bytes.length;};
 const object=(n,...items)=>{offsets[n]=pos;add(n+" 0 obj\n");items.forEach(add);add("\nendobj\n");};
 const size=(50*72/25.4).toFixed(4),command="q "+size+" 0 0 "+size+" 0 0 cm /Im Do Q\n";
 add("%PDF-1.4\n");object(1,"<< /Type /Catalog /Pages 2 0 R >>");
 object(2,"<< /Type /Pages /Count 1 /Kids [3 0 R] >>");
 object(3,"<< /Type /Page /Parent 2 0 R /MediaBox [0 0 "+size+" "+size+"] /Resources << /XObject << /Im 4 0 R >> >> /Contents 5 0 R >>");
 object(4,"<< /Type /XObject /Subtype /Image /Width 400 /Height 400 /ColorSpace /DeviceGray /BitsPerComponent 1 /Interpolate false /Length "+bits.length+" >>\nstream\n",bits,"\nendstream");
 object(5,"<< /Length "+enc.encode(command).length+" >>\nstream\n"+command+"endstream");
 const xref=pos;add("xref\n0 6\n0000000000 65535 f \n"+offsets.slice(1).map(n=>String(n).padStart(10,"0")+" 00000 n \n").join("")+"trailer\n<< /Size 6 /Root 1 0 R >>\nstartxref\n"+xref+"\n%%EOF\n");
 return new Blob(parts,{type:"application/pdf"});
}
el("idea-form").addEventListener("submit",event=>{event.preventDefault();const raw=el("idea").value;const value=norm(raw);const f=raw.length<=120&&value&&fixtures.find(f=>f[locale==="en"?1:2].some(p=>norm(p)===value));if(!f){clearPreview();el("idea").value="";message("invalid",true);return;}show(f);});
el("language").addEventListener("change",()=>{locale=el("language").value==="de"?"de":"en";renderLanguage();});
el("reset").addEventListener("click",()=>{clearPreview();el("idea").value="";message(null);});
el("simulate").addEventListener("click",()=>{if(!packed||printed)return;printed=true;buttons();message("printing");});
el("pdf").addEventListener("click",()=>{if(!packed||!selected)return;const url=URL.createObjectURL(pdfBlob(packed));const a=document.createElement("a");a.href=url;a.download="sticker-"+selected[0]+".pdf";document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2000);message("downloaded");});
renderLanguage();
