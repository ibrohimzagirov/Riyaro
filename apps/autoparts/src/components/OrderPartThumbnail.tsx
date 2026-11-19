import {Package} from 'lucide-react';
import Drawing from './ColoredPartIllustration';
import {demoDiagramKind} from './OrderPartDiagram';
export default function OrderPartThumbnail({category,label,partNumber,brand}:{category:string;label:string;partNumber?:string;brand?:string}){
 const kind=demoDiagramKind({partNumber:partNumber??'',brand:brand??''})??({filters:'filter',brakes:'brakes',electrical:'battery',oils:'fluid',suspension:'suspension'} as Record<string,string>)[category];
 return <span className="order-part-thumbnail" role="img" aria-label={label}>{kind?<Drawing kind={kind} sizes="88px"/>:<Package aria-hidden="true"/>}</span>;
}
