import type { FinalReportModel } from "./final-report";
import { BRAND } from "./brand";
import { reportGenerationDate } from "./report-date";

/** PDF geometry is in millimetres; colours are resolved from the shared report tokens. */
export type ReportLogos=Map<string,{data:string;ratio:number}>;
/** Reads each distinct school logo once as PNG data. Unreadable logos are left out (never thrown). */
export async function loadReportLogos(reports: Pick<FinalReportModel,"logoUrl">[]): Promise<ReportLogos> {
  const logos:ReportLogos=new Map();const tried=new Set<string>();
  for(const r of reports){
    if(!r.logoUrl || tried.has(r.logoUrl))continue;tried.add(r.logoUrl);
    let objectUrl="";
    try{
      const response=await fetch(r.logoUrl);if(!response.ok)throw new Error(`Logo ${response.status}`);
      objectUrl=URL.createObjectURL(await response.blob());
      const img=new Image();img.src=objectUrl;await img.decode();
      if(!img.naturalWidth || !img.naturalHeight)throw new Error("Logo has no size.");
      const scale=Math.min(1,1024/Math.max(img.naturalWidth,img.naturalHeight));
      const c=document.createElement("canvas");c.width=Math.max(1,Math.round(img.naturalWidth*scale));c.height=Math.max(1,Math.round(img.naturalHeight*scale));
      const ctx=c.getContext("2d");if(!ctx)throw new Error("Image could not be read.");
      ctx.drawImage(img,0,0,c.width,c.height);logos.set(r.logoUrl,{data:c.toDataURL("image/png"),ratio:c.width/c.height});
    }catch(e){console.warn("School logo unavailable; reports use the school-name header.",e);}
    finally{if(objectUrl)URL.revokeObjectURL(objectUrl);}
  }
  return logos;
}
/** Safe file name for one learner's report inside a ZIP; `taken` keeps names unique. */
export function reportFileName(r: Pick<FinalReportModel,"learnerName"|"number"|"term"|"year">, taken: Set<string>) {
  const clean=(v:string)=>v.normalize("NFKD").replace(/[^A-Za-z0-9]+/g,"_").replace(/^_+|_+$/g,"");
  const base=[clean(r.learnerName) || "Learner",clean(String(r.number)),`Term_${r.term}_${r.year}`].filter(Boolean).join("_");
  let name=`${base}.pdf`;for(let i=2;taken.has(name.toLowerCase());i++)name=`${base}_${i}.pdf`;
  taken.add(name.toLowerCase());return name;
}
/** One PDF per learner, packed without recompression (PDFs are already compressed). */
export type ReportOfficialAssets = { headteacherName: string; signature: {data:string;ratio:number} | null; stamp: {data:string;ratio:number} | null };
export async function finalReportsZip(reports: FinalReportModel[], onProgress?: (done:number,total:number)=>void, official?: ReportOfficialAssets) {
  const {default:JSZip}=await import("jszip");
  const zip=new JSZip();const logos=await loadReportLogos(reports);const taken=new Set<string>();
  for(const [i,r] of reports.entries()){onProgress?.(i,reports.length);zip.file(reportFileName(r,taken),await finalReportsPdf([r],{logos,official}));}
  return zip.generateAsync({type:"blob",compression:"STORE"});
}

export async function finalReportsPdf(reports: FinalReportModel[], options: {logos?:ReportLogos; onProgress?:(done:number,total:number)=>void; official?:ReportOfficialAssets}={}) {
  const [{jsPDF},{default:autoTable}]=await Promise.all([import("jspdf"),import("jspdf-autotable")]);
  const doc=new jsPDF({unit:"mm",format:"a4",orientation:"portrait"});
  const generatedDate=reportGenerationDate();
  const css=getComputedStyle(document.documentElement);
  const color=(token:string):[number,number,number]=>{const v=css.getPropertyValue(token).trim();return [parseInt(v.slice(1,3),16),parseInt(v.slice(3,5),16),parseInt(v.slice(5,7),16)];};
  const ink=color("--report-ink"),paper=color("--report-paper"),rule=color("--report-rule"),green=color("--report-green"),blue=color("--report-blue"),gold=color("--report-gold");
  // A logo that cannot be read must never stop the reports: those pages fall back to the school-name header.
  const logos=options.logos ?? await loadReportLogos(reports);
  for(const [index,r] of reports.entries()){
    if(index)doc.addPage();
    if(index%10===0){options.onProgress?.(index,reports.length);await new Promise(resolve=>setTimeout(resolve,0));}
    const M=17,W=176;let y=17;
    const logo=r.logoUrl ? logos.get(r.logoUrl):null;
    let x=M+4+(logo ? Math.min(16,16*logo.ratio)+4:0);
    doc.setFont("helvetica","bold");doc.setFontSize(12);
    const nameLines=doc.splitTextToSize(r.schoolName.toUpperCase(),M+W-x-28);
    doc.setFontSize(7);const contactLines=r.contacts ? doc.splitTextToSize(r.contacts,M+W-x-28):[];
    const titleY=9+nameLines.length*5;
    const headerHeight=Math.max(22,titleY+6+contactLines.length*3.5);
    doc.setFillColor(...ink);doc.rect(M,y,W,headerHeight,"F");
    if(logo){const w=Math.min(16,16*logo.ratio),h=w/logo.ratio;doc.addImage(logo.data,"PNG",M+4,y+(headerHeight-h)/2,w,h);}
    doc.setTextColor(...paper);doc.setFont("helvetica","bold");doc.setFontSize(12);
    doc.text(nameLines,x,y+7);
    doc.setFontSize(7);doc.text("END-TERM LEARNER PERFORMANCE REPORT · CBC KENYA",x,y+titleY);
    if(contactLines.length)doc.text(contactLines,x,y+titleY+4);
    doc.text(`${r.year}\nTerm ${r.term}\n${r.status === "approved" ? "APPROVED" : "PREVIEW"}`,M+W-4,y+7,{align:"right"});
    y+=headerHeight+3;doc.setTextColor(...ink);
    const styles={font:"helvetica",fontSize:7,textColor:ink,lineColor:rule,lineWidth:0.1,cellPadding:1.6};
    autoTable(doc,{startY:y,margin:{left:M,right:M},theme:"plain",styles:{...styles,lineWidth:0,fillColor:color("--report-alt")},body:[[`NAME\n${r.learnerName}`,`ASSESSMENT / ADM. NO.\n${r.number}`,`GRADE\n${r.grade}`,`STREAM\n${r.stream || "—"}`],[`ACADEMIC YEAR\n${r.year}`,`TERM\n${r.term}`,`SCHOOL CODE\n${r.schoolCode}`,`CLASS TEACHER\n${r.classTeacher || "—"}`]],columnStyles:{0:{cellWidth:W/4},1:{cellWidth:W/4},2:{cellWidth:W/4},3:{cellWidth:W/4}}});
    const end=()=> (doc as unknown as {lastAutoTable:{finalY:number}}).lastAutoTable.finalY;
    y=end()+3;
    const examWidth=(W-100)/Math.max(r.exams.length,1);
    const columnStyles: Record<number,{cellWidth:number}>={0:{cellWidth:48},1:{cellWidth:40},[r.exams.length+2]:{cellWidth:12}};
    r.exams.forEach((_,i)=>{columnStyles[i+2]={cellWidth:examWidth};});
    const n=(v:number|null)=>v==null ? "—":v.toFixed(1);
    autoTable(doc,{startY:y,margin:{left:M,right:M},theme:"striped",styles:{...styles,fontSize:6.8},headStyles:{fillColor:ink,textColor:paper,fontSize:6.2},alternateRowStyles:{fillColor:color("--report-alt")},head:[["Learning Area","Teacher",...r.exams.map(e=>e.replaceAll("_"," ")),"Avg"]],body:[...r.rows.map(row=>[row.subject,row.teacher || "—",...r.exams.map((_,i)=>{const c=row.exams[i];return c ? `${n(c.percentage)}  ${c.code}`:"—";}),n(row.average)]),["TOTAL MARKS","",...r.exams.map((_,i)=>{const c=r.totals[i];return c ? `${Number(c.score.toFixed(1))} /${Number(c.max.toFixed(1))}`:"—";}),"—"],["OVERALL AVERAGE","",...r.exams.map((_,i)=>{const c=r.totals[i];return c ? `${n(c.percentage)}  ${c.code}`:"—";}),r.overall==null ? "—":`${n(r.overall)}%`]],columnStyles,rowPageBreak:"avoid",didParseCell:({cell,row,column,section})=>{
      if(section!=="body")return;
      if(column.index>=2)cell.styles.textColor=green;
      if(row.index===r.rows.length){cell.styles.textColor=ink;cell.styles.fillColor=color("--report-paper");cell.styles.fontStyle="bold";cell.styles.lineColor=gold;cell.styles.lineWidth={top:0.4};}
      if(row.index===r.rows.length+1){cell.styles.fillColor=color("--report-tint");cell.styles.fontStyle="bold";}
    }});
    y=end()+3;
    autoTable(doc,{startY:y,margin:{left:M,right:M},theme:"grid",styles,body:[[{content:`CLASS TEACHER'S COMMENT\n${r.teacherComment || "—"}\nName: ${r.classTeacher || "________________"}\nSignature: ____________ Date: ${generatedDate}`},{content:`HEAD TEACHER'S COMMENT\n${r.headComment || "—"}\nName: ${r.headTeacher || "________________"}\nSignature: ____________ Date: ${generatedDate}\n${r.date ? `Approved: ${r.date}\n`:""}Term closes: ${r.closingDate || "___________"}`}],[{content:`ACHIEVEMENT LEVELS\n${r.bands.map(b=>`${b.code} · ${b.label} (${b.min}–${b.max}%)`).join("\n")}`},{content:"PARENT / GUARDIAN ACKNOWLEDGEMENT\nName: _______________________\nSignature: _____________________\nDate: _________________________"}]],columnStyles:{0:{cellWidth:W/2},1:{cellWidth:W/2}},rowPageBreak:"avoid",didParseCell:({cell,row,column})=>{cell.styles.fillColor=color(row.index===0 && column.index===0 ? "--report-tint":"--report-alt");}});
    y=end()+4;
    const remarks=r.rows.filter(row=>row.remark);
    if(remarks.length){autoTable(doc,{startY:y,margin:{left:M,right:M},theme:"grid",styles,head:[["Learning area","Teacher's remark"]],headStyles:{fillColor:ink,textColor:paper},body:remarks.map(row=>[row.subject,row.remark ?? ""]),rowPageBreak:"avoid"});y=end()+4;}
    if(r.strengths || r.improvement){autoTable(doc,{startY:y,margin:{left:M,right:M},theme:"grid",styles,body:[["Strengths",r.strengths || "—"],["Areas for improvement",r.improvement || "—"]],rowPageBreak:"avoid"});y=end()+6;}
    if(y+76>280){doc.addPage();y=16;doc.setFontSize(9);doc.text(`${r.schoolName} · ${r.learnerName} · Term ${r.term} ${r.year}`,M,y);y+=8;}
    doc.setFontSize(8);doc.setFont("helvetica","bold");doc.text("PERFORMANCE CHARTS · SUBJECT SCORES (%)",M,y);y+=4;
    doc.setFillColor(...color("--report-alt"));doc.rect(M,y,W,36,"F");
    const colors=[green,blue,gold];const group=W/Math.max(r.rows.length,1),chartHeight=22;
    for(const [i,row] of r.rows.entries()){
      const barWidth=Math.min(3,group/(Math.max(r.exams.length,1)+2));
      for(const [j,v] of row.exams.entries()){doc.setFillColor(...(colors[j%3] ?? green));const h=(v?.percentage ?? 0)/100*chartHeight;doc.rect(M+i*group+j*barWidth,y+chartHeight-h,barWidth-0.4,h,"F");}
      doc.setFontSize(5);doc.text(doc.splitTextToSize(row.subject,group-1).slice(0,3),M+i*group,y+chartHeight+3);
    }
    y+=chartHeight+14;doc.setFontSize(7);
    for(const [i,k] of r.exams.entries()){doc.setTextColor(...(colors[i%3] ?? green));doc.text(k.replaceAll("_"," "),M+i*(W/Math.max(r.exams.length,1)),y);}
    y+=6;doc.setTextColor(...ink);doc.text("ASSESSMENT AVERAGE TREND",M,y);y+=4;
    doc.setFillColor(...color("--report-alt"));doc.rect(M,y,W,26,"F");
    const trendHeight=18,trendGroup=W/Math.max(r.exams.length,1);
    r.totals.forEach((v,i)=>{const gx=M+(i+0.5)*trendGroup;const h=(v?.percentage ?? 0)/100*trendHeight;doc.setFillColor(...green);doc.rect(gx-5,y+trendHeight-h,10,h,"F");doc.setFontSize(6);doc.setTextColor(...green);doc.text(v ? `${v.percentage.toFixed(1)}%`:"—",gx,y+trendHeight-h-1,{align:"center"});doc.setTextColor(...ink);doc.text(doc.splitTextToSize(r.exams[i]?.replaceAll("_"," ") ?? "",trendGroup-2),gx,y+trendHeight+3,{align:"center"});});
    doc.setFontSize(6);doc.text(`${BRAND.product} · ${r.schoolName} · ${BRAND.company}`,105,290,{align:"center"});
    if (options.official) {
      doc.addPage();
      doc.setTextColor(...ink); doc.setFont("helvetica","bold"); doc.setFontSize(12);
      doc.text(r.schoolName.toUpperCase(),105,24,{align:"center"});
      doc.setFontSize(10); doc.text("OFFICIAL END-TERM REPORT APPROVAL",105,32,{align:"center"});
      doc.setFont("helvetica","bold"); doc.setFontSize(10); doc.text("HEADTEACHER",22,75);
      if (options.official.headteacherName) { doc.setFont("helvetica","normal"); doc.text(options.official.headteacherName,22,84); }
      if (options.official.signature) { const h=18,w=Math.min(65,h*options.official.signature.ratio); doc.addImage(options.official.signature.data,"PNG",22,87,w,h); }
      doc.setDrawColor(80); doc.line(22,110,95,110); doc.setFontSize(8); doc.text(`Headteacher signature · Date: ${generatedDate}`,22,116);
      doc.setFont("helvetica","bold"); doc.setFontSize(10); doc.text("OFFICIAL SCHOOL STAMP",125,75);
      if (options.official.stamp) { const h=38,w=Math.min(55,h*options.official.stamp.ratio); doc.addImage(options.official.stamp.data,"PNG",130,82,w,h); }
      doc.setDrawColor(80); doc.rect(125,80,62,45);
      doc.setFont("helvetica","normal"); doc.setFontSize(9); doc.text(`Learner: ${r.learnerName}`,22,145); doc.text(`Grade: ${r.grade} · Term ${r.term} ${r.year}`,22,152); doc.text(`Report generated: ${generatedDate}`,22,160);
    }
  }
  return doc.output("blob");
}