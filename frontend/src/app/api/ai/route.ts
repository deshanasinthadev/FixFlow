import { assertLocal, failure, RequestError } from "@/server/http";
import { db } from "@/server/database";
import * as s from "@/server/database/schema";
import { finance, isActive, overview, sriLankaDay, topProducts } from "@/server/reporting-service";

const rs = (value:number)=>"Rs. "+value.toLocaleString("en-LK",{maximumFractionDigits:2});
const stock = (p:{stock:number|null}) => p.stock ?? 0;

async function diagnose(input: Record<string, unknown>) {
  const category=({laptop:"laptop",desktop:"desktop",tablet:"tablet",phone:"mobile",mobile:"mobile"} as Record<string,string>)[String(input.deviceType).toLowerCase()] ?? "other";
  const symptoms=[input.problem,input.symptoms,input.errorCode].filter((value)=>typeof value==="string" && value.trim()).join(". ").slice(0,2000);
  if (!symptoms) throw new RequestError("Describe the device symptoms first.");
  const brand=String(input.brand || "Unknown").slice(0,100), model=String(input.model || "Unknown").slice(0,100);
  const ml=new URL(process.env.FIXFLOW_ML_URL || "http://127.0.0.1:4191");
  if (ml.protocol!=="http:" || ml.hostname!=="127.0.0.1") throw new RequestError("Configure the local Python diagnosis service.",503);
  const response=await fetch(new URL("/predict",ml),{method:"POST",headers:{"Content-Type":"application/json"},
    body:JSON.stringify({category,brand,model,symptoms}),signal:AbortSignal.timeout(6000)});
  if (!response.ok) throw new RequestError("The Python diagnosis service did not respond successfully.",503);
  const result=await response.json();
  await db.insert(s.aiDiagnostics).values({symptoms,result});
  const proposal=result.suggestion;
  if (!proposal) return {summary:"The Python model found insufficient evidence. A technician should inspect the device.",
    causes:[],tests:[],parts:[],steps:[],disclaimer:"Check the symptoms and retry with more detail."};
  const similar=(await db.select().from(s.repairs)).filter((row)=>row.diagnosis?.includes(proposal.fault)).slice(0,3);
  return {summary:proposal.fault+" · Estimated "+rs(proposal.estimated_cost_minor/100)+" · "+proposal.estimated_minutes+" min",
    causes:proposal.candidates.map((entry:{fault:string;model_probability:number})=>({cause:entry.fault,prob:Math.round(entry.model_probability*100)})),
    tests:proposal.recommendations,parts:[],steps:proposal.recommendations,
    similar:similar.map((row)=>({job:row.jobId,device:[row.brand,row.model].join(" "),outcome:row.status})),
    disclaimer:"Python demo-model estimate based on synthetic examples. A technician must confirm the diagnosis."};
}

export async function POST(request: Request) {
  try {
    assertLocal(request);
    const input=await request.json();
    if (input.mode==="diagnose") return Response.json(await diagnose(input));
    const data=await overview();
    const [repairs,invoices,products]=data;
    const people=data[9];
    const active=repairs.filter((row)=>isActive(row.status));
    const low=products.filter((p)=>p.category!=="Services" && stock(p)<=(p.minStock??0)).sort((a,b)=>stock(a)-stock(b));
    const month=finance(data,"month"), today=finance(data,"today");
    if (input.mode==="forecast") {
      const past=sriLankaDay(new Date(Date.now()-90*86_400_000));
      const sold=new Map(topProducts(data,past,today.today).map((item)=>[item.id,item.sold]));
      return Response.json({rows:products.filter((p)=>p.category!=="Services").map((p)=>{
        const monthly=(sold.get(p.id)??0)/3;
        const daysLeft=monthly?Math.floor(stock(p)*30/monthly):null;
        return {product:p.name,stock:stock(p),avgMonthly:Number(monthly.toFixed(1)),daysLeft,
          reorder:Math.max(0,Math.ceil(monthly)+(p.minStock??0)-stock(p)),urgency:stock(p)<=(p.minStock??0)?"Critical":"Normal"};
      })});
    }
    if (input.mode!=="chat" || typeof input.message!=="string" || !input.message.trim()) throw new RequestError("Enter a question.");
    const original=input.message.trim().slice(0,1000);
    const q=original.toLowerCase();
    let answer: string;
    let rows: string[][] = [], columns: string[] = [];
    if (/taking too long|overdue|past due/.test(q)) {
      const overdue=active.filter((row)=>row.dueDate && row.dueDate.valueOf()<Date.now());
      answer=overdue.length+" active repairs are past their due date.";
      columns=["Job","Device","Due date","Technician"];
      rows=overdue.slice(0,12).map((row)=>[row.jobId,[row.brand,row.model].join(" "),sriLankaDay(row.dueDate!),row.technicianName??"Unassigned"]);
    } else if (/sold|top sell|best sell/.test(q)) {
      const best=topProducts(data,month.start,month.today).slice(0,8);
      answer=best.length?"Top stocked products by units sold this month.":"No stocked items sold this month.";
      columns=["Product","Units sold"];rows=best.map((row)=>[row.name,String(row.sold)]);
    } else if (/stock|reorder|inventory/.test(q)) {
      answer=low.length+" stocked products are at or below minimum stock.";
      columns=["Product","Stock","Minimum"];
      rows=low.slice(0,10).map((p)=>[p.name,String(stock(p)),String(p.minStock??0)]);
    } else if (/revenue|profit|earning|made/.test(q)) {
      const period=/today/.test(q)?today:month;
      answer="Recorded "+(/today/.test(q)?"today":"this month")+": "+rs(period.totals.revenue)+" revenue and "+rs(period.totals.profit)+" profit after recorded costs and expenses.";
      columns=["Period","Revenue","Expenses","Profit"];
      rows=[[period.start+" to "+period.today,rs(period.totals.revenue),rs(period.totals.expenses),rs(period.totals.profit)]];
    } else if (/tech(nician)?|available|workload/.test(q)) {
      const staff=people.filter((person)=>person.role==="Technician" && person.active).map((person)=>({name:person.name,jobs:active.filter((row)=>row.technicianId===person.id).length})).sort((a,b)=>a.jobs-b.jobs);
      answer=staff.length+" technicians are active. "+(staff[0]?staff[0].name+" has the lowest current workload.":"");
      columns=["Technician","Active repairs"];rows=staff.map((row)=>[row.name,String(row.jobs)]);
    } else if (/unpaid|outstanding|invoice/.test(q)) {
      const unpaid=invoices.filter((row)=>Number(row.balance)>0);
      answer=unpaid.length+" invoices have an unpaid balance.";
      columns=["Invoice","Customer","Balance"];rows=unpaid.slice(0,10).map((row)=>[row.invoiceNo??"",row.customerName??"",rs(Number(row.balance))]);
    } else if (/repair|pending/.test(q)) {
      answer=active.length+" repairs are still pending delivery.";
      columns=["Job","Device","Status"];rows=active.slice(0,12).map((row)=>[row.jobId,[row.brand,row.model].join(" "),row.status??""]);
    } else if (/diagnos|turning on|turn on/.test(q)) {
      const result=await diagnose({deviceType:"Laptop",brand:"Generic",model:"Laptop",problem:original});
      answer=result.summary; columns=["Bench checks"]; rows=result.tests.map((item:string)=>[item]);
    } else answer="Ask about revenue, top products, pending or overdue repairs, restocking, available technicians, invoices, or a laptop fault.";
    await db.insert(s.aiConversations).values({title:original,turns:[{role:"user",text:original},{role:"ai",text:answer}]});
    return Response.json({answer,cards:[],table:columns.length?{columns,rows}:null});
  } catch(error) { return failure(error); }
}
