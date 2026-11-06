'use client';
import {useState} from 'react';
import {Camera,ChevronLeft,ChevronRight} from 'lucide-react';
import type {Locale} from '@/lib/i18n';
import './DemoExperience.css';
const copy={ru:{photo:'Фотографии',none:'Фотографии пока не добавлены',demo:'Учебное фото для примера; не снимок конкретного товара или организации.'},en:{photo:'Photos',none:'No photos added yet',demo:'Sample photo, not a photo of this specific item or business.'},ar:{photo:'الصور',none:'لم تُضف صور بعد',demo:'صورة توضيحية، وليست صورة لهذا المنتج أو المتجر بعينه.'}};
export default function PhotoGallery({photos=[],title,locale,compact=false}:{photos?:string[];title:string;locale:Locale;compact?:boolean}){
 const [index,setIndex]=useState(0),[failed,setFailed]=useState<string[]>([]);const c=copy[locale];
 const safe=photos.filter(url=>/^\/demo\/[a-z0-9-]+\.jpg$/.test(url)&&!failed.includes(url));const current=safe[index%safe.length];
 if(!current)return <div className={`photo-empty ${compact?'compact':''}`}><Camera size={24}/>{!compact&&<span>{c.none}</span>}</div>;
 return <figure className={`photo-gallery ${compact?'compact':''}`}><a href={current} target="_blank" rel="noopener noreferrer" aria-label={`${c.photo}: ${title}`}><img src={current} alt={`${title} · ${c.photo}`} loading="lazy" onError={()=>setFailed(old=>[...old,current])}/></a>{!compact&&<><figcaption>{c.demo}</figcaption>{safe.length>1&&<div><button type="button" className="icon-button" aria-label={locale==='ru'?'Предыдущее фото':locale==='ar'?'الصورة السابقة':'Previous photo'} onClick={()=>setIndex((index+safe.length-1)%safe.length)}><ChevronLeft/></button><span>{index%safe.length+1} / {safe.length}</span><button type="button" className="icon-button" aria-label={locale==='ru'?'Следующее фото':locale==='ar'?'الصورة التالية':'Next photo'} onClick={()=>setIndex((index+1)%safe.length)}><ChevronRight/></button></div>}</>}</figure>;
}
