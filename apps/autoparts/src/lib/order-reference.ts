/** Display-only label. Original IDs remain unchanged in routes and API calls. */
export function orderReference(id:string):string {
 const privateDemo=/^private-demo-v1-order-(\d+)$/.exec(id);
 if(privateDemo)return `DEMO-P-${privateDemo[1]}`;
 const demo=/^market-demo-(\d+)-(order|selection)-(\d+)$/.exec(id);
 if(demo)return `DEMO-${demo[1]}-${demo[2]==='order'?'O':'S'}${demo[3]}`;
 // Complete UUID in a compact, reversible base36 representation (no collisions).
 if(/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id))return 'G-'+BigInt('0x'+id.replaceAll('-','')).toString(36).toUpperCase();
 return id;
}
