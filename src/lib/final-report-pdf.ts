import type { FinalReportModel } from "./final-report";
import { BRAND } from "./brand";

/** PDF geometry is in millimetres; colours are resolved from the shared report tokens. */
export async function finalReportsPdf(reports: FinalReportModel[]) {
  const [{jsPDF},{default:autoTable}]=await Promise.all([import("jspdf"),import("jspdf-autotable")]);
  const doc=new jsPDF({unit:"mm",format:"a4",orientation:"portrait"});
  const css=getComputedStyle(document.documentElement);
  const color=(token:string):[number,number,number]=>{const v=css.getPropertyValue(token).trim();return [parseInt(v.slice(1,3),16),parseInt(v.slice(3,5),16),parseInt(v.slice(5,7),16)];};
  const ink=color("--report-ink"),paper=color("--report-paper"),rule=color("--report-rule"),green=color("--report-green"),blue=color("--report-blue"),gold=color("--report-gold");
  const logos=new Map<string,{data:string;ratio:number}>();
  for(const r of reports){
    if(!r.logoUrl || logos.has(r.logoUrl)) continue;
    const img=new Image();img.crossOrigin="anonymous";img.src=r.logoUrl;
    try {await img.decode();const c=document.createElement("canvas");c.width=img.naturalWidth;c.height=img.naturalHeight;const ctx=c.getContext("2d");if(!ctx)throw new Error("Image could not be read.");ctx.drawImage(img,0,0);logos.set(r.logoUrl,{data:c.toDataURL("image/png"),ratio:c.width/c.height});}
    catch {throw new Error("The school logo could not be loaded. Please retry before exporting.");}
  }
  for(const [index,r] of reports.entries()){
    if(index)doc.addPage();
    const M=14,W=182;let y=14;
    doc.setFillColor(...ink);doc.rect(M,y,W,27,"F");
    const logo=r.logoUrl ? logos.get(r.logoUrl):null;
    let x=M+4;
    if(logo){const w=Math.min(20,20*logo.ratio),h=w/logo.ratio;doc.addImage(logo.data,"PNG",x,y+(27-h)/2,w,h);x+=w+4;}
    doc.setTextColor(...paper);doc.setFont("helvetica","bold");doc.setFontSize(12);
    const nameLines=doc.splitTextToSize(r.schoolName.toUpperCase(),M+W-x-28);doc.text(nameLines,x,y+7);
    doc.setFontSize(7);doc.text("LEARNER'S FINAL ACADEMIC REPORT",x,y+18);
    if(r.contacts)doc.text(doc.splitTextToSize(r.contacts,M+W-x-28).slice(0,2),x,y+22);
    doc.text(`${r.year}\nTerm ${r.term}\n${r.status === "approved" ? "APPROVED" : "PREVIEW"}`,M+W-4,y+7,{align:"right"});
    y+=30;doc.setTextColor(...ink);
    const styles={font:"helvetica",fontSize:8,textColor:ink,lineColor:rule,lineWidth:0.15,cellPadding:2};
    autoTable(doc,{startY:y,margin:{left:M,right:M},theme:"grid",styles,body:[["NAME",r.learnerName,"GRADE / STREAM",`${r.grade} ${r.stream}`],["ASSESSMENT / ADM. NO.",r.number,"YEAR / TERM",`${r.year} / ${r.term}`],["CLASS TEACHER",r.classTeacher || "—","SCHOOL CODE",r.schoolCode]],columnStyles:{0:{fontStyle:"bold",cellWidth:35},2:{fontStyle:"bold",cellWidth:32}}});
    const end=()=> (doc as unknown as {lastAutoTable:{finalY:number}}).lastAutoTable.finalY;
    y=end()+3;
    autoTable(doc,{startY:y,margin:{left:M,right:M},theme:"grid",styles,headStyles:{fillColor:ink,textColor:paper},head:[["Learning Area","Teacher",...r.exams.map(k=>k.replaceAll("_"," ").toUpperCase()),"Avg % / Level"]],body:[...r.rows.map(row=>[row.subject,row.teacher || "—",...row.exams.map(v=>v ? `${v.score}/${v.max}\n${v.code} · ${v.percentage.toFixed(1)}%`:"—"),row.average == null ? "—":`${row.average.toFixed(1)}\n${row.code}`]),["TOTAL MARKS","",...r.totals.map(v=>v ? `${v.score}/${v.max}`:"—"),"—"],["OVERALL AVERAGE","",...r.totals.map(v=>v ? `${v.percentage.toFixed(1)}%`:"—"),r.overall == null ? "—":`${r.overall.toFixed(1)}%`]],rowPageBreak:"avoid"});
    y=end()+3;
    autoTable(doc,{startY:y,margin:{left:M,right:M},theme:"grid",styles,body:[[{content:`CLASS TEACHER'S COMMENT\n${r.teacherComment || "—"}\n\nName: ${r.classTeacher || "________________"}\nSignature: ____________ Date: ____________`},{content:`HEADTEACHER'S COMMENT\n${r.headComment || "—"}\n\nName: ${r.headTeacher || "________________"}\nSignature: ____________ Date: ____________\n${r.date ? `Approved: ${r.date}\n`:""}Term closes: ${r.closingDate || "___________"}`}],[{content:`ACHIEVEMENT LEVELS\n${r.bands.map(b=>`${b.code} · ${b.label} (${b.min}–${b.max}%)`).join("\n")}`},{content:"PARENT / GUARDIAN ACKNOWLEDGEMENT\nName: _______________________\nSignature: _____________________\nDate: _________________________\nSchool stamp: __________________"}]],columnStyles:{0:{cellWidth:W/2},1:{cellWidth:W/2}},rowPageBreak:"avoid"});
    y=end()+6;
    if(y+62>282){doc.addPage();y=16;doc.setFontSize(9);doc.text(`${r.schoolName} · ${r.learnerName} · Term ${r.term} ${r.year}`,M,y);y+=8;}
    doc.setFontSize(8);doc.setFont("helvetica","bold");doc.text("PERFORMANCE CHARTS · SUBJECT SCORES (%)",M,y);y+=4;
    const colors=[green,blue,gold];const group=W/Math.max(r.rows.length,1),chartHeight=20;
    for(const [i,row] of r.rows.entries()){
      const barWidth=Math.min(3,group/(Math.max(r.exams.length,1)+2));
      for(const [j,v] of row.exams.entries()){doc.setFillColor(...(colors[j%3] ?? green));const h=(v?.percentage ?? 0)/100*chartHeight;doc.rect(M+i*group+j*barWidth,y+chartHeight-h,barWidth-0.4,h,"F");}
      doc.setFontSize(5);doc.text(doc.splitTextToSize(row.subject,group-1).slice(0,3),M+i*group,y+chartHeight+3);
    }
    y+=chartHeight+14;doc.setFontSize(7);
    for(const [i,k] of r.exams.entries()){doc.setTextColor(...(colors[i%3] ?? green));doc.text(k.replaceAll("_"," "),M+i*(W/Math.max(r.exams.length,1)),y);}
    y+=6;doc.setTextColor(...ink);doc.text("ASSESSMENT AVERAGE TREND",M,y);y+=4;
    r.totals.forEach((v,i)=>{const gx=M+i*(W/Math.max(r.exams.length,1));doc.text(`${r.exams[i]?.replaceAll("_"," ")} · ${v ? v.percentage.toFixed(1)+"%":"—"}`,gx,y);});
    doc.setFontSize(6);doc.text(`${BRAND.product} · ${r.schoolName} · ${BRAND.company}`,105,290,{align:"center"});
  }
  return doc.output("blob");
}