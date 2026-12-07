import { assertLocal, failure } from "@/server/http";
import { finance, isActive, overview, sriLankaDay, topProducts } from "@/server/reporting-service";

export async function GET(request: Request) {
  try {
    assertLocal(request);
    const data = await overview();
    const [repairs,invoices,products,expenses,customers,payments,warranties,quotations,,staff] = data;
    const periods = Object.fromEntries(["today","week","month","year"].map((range)=>[range,finance(data,range)]));
    const active=repairs.filter((row)=>isActive(row.status));
    const low=products.filter((row)=>row.category!=="Services" && (row.stock??0)<=(row.minStock??0));
    const today=sriLankaDay(new Date());
    const sortDate = (a: Date | null, b: Date | null) => (b?.valueOf()??0)-(a?.valueOf()??0);
    return Response.json({
      kpis: {todayRevenue:periods.today.totals.revenue,activeRepairs:active.length,todaySales:periods.today.totals.saleCount,
        todayExpenses:periods.today.totals.expenses,todayExpenseCount:expenses.filter((row)=>row.date&&sriLankaDay(row.date)===today).length,
        lowStockCount:low.length,outstanding:invoices.reduce((sum,row)=>sum+Number(row.balance??0),0),
        totalCustomers:customers.length,totalProducts:products.length,activeWarranties:warranties.filter((row)=>row.status==="Active").length,
        pendingQuotes:quotations.filter((row)=>["Sent","Draft"].includes(row.status??"")).length,
        totalPayments:payments.reduce((sum,row)=>sum+Number(row.amount??0),0)},
      periods, revenueSeries:periods.month.series,
      activeRepairsList:active.sort((a,b)=>sortDate(a.createdAt,b.createdAt)).slice(0,8),
      recentInvoices:invoices.sort((a,b)=>sortDate(a.date,b.date)).slice(0,6),
      waitingDiagnosis:active.filter((row)=>["Received","Diagnosing"].includes(row.status??"")).length,
      lowStockList:low.sort((a,b)=>(a.stock??0)-(b.stock??0)).slice(0,6),
      topProducts:topProducts(data,periods.month.start,today).slice(0,8),
      workloads:staff.filter((row)=>row.role==="Technician").map((row)=>({name:row.name,active:active.filter((repair)=>repair.technicianId===row.id).length,available:row.active})),
    });
  } catch (error) { return failure(error); }
}
