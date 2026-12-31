import { cases } from "../cases";
import { providers } from "../providers";
import { series, type SeriesEdition } from "./change";

export function schedule(){
 const c=cases.find(c=>c.id==="C1")!;
 const [v1,v2,v3]=series;
 const block=(repeat:number,order:SeriesEdition[])=>order.flatMap((id,index)=>
   ((repeat+index)%2?[...providers]:[...providers].reverse()).map(provider=>({id,provider,repeat,c})));
 return [...block(4,[v1,v3,v2]),...block(5,[v2,v3,v1]),...block(1,[v3]),...block(2,[v3]),...block(3,[v3])];
}
