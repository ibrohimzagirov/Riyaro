import { isMapPoint, type MapPoint } from './navigation-links';
export type LocationDraft={address:string;district:string;entranceNote:string;latitude:string;longitude:string;locationConfirmed:boolean};
export const emptyLocationDraft:LocationDraft={address:'',district:'',entranceNote:'',latitude:'',longitude:'',locationConfirmed:false};
/** A geocoder selection is one change: the address cannot race the coordinates. */
export function locationWithPoint(value:LocationDraft,point:MapPoint,address?:string):LocationDraft {
  if(!isMapPoint(point))throw new Error('INVALID_COORDINATES');
  return {...value,address:address??value.address,latitude:String(point.latitude),longitude:String(point.longitude),locationConfirmed:false};
}
