import {useId} from 'react';

/** Original educational artwork; material colours make the synthetic examples recognizable. */
export default function ColoredPartIllustration({kind}:{kind:string}){
 const id=useId().replace(/:/g,''),paint=(name:string)=>`url(#${id}-${name})`;
 return <svg className="part-illustration" viewBox="0 0 340 160" fill="none" aria-hidden="true">
  <defs>
   <linearGradient id={`${id}-metal`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="var(--part-metal-light)"/><stop offset=".46" stopColor="var(--part-metal-mid)"/><stop offset=".62" stopColor="var(--part-metal-light)"/><stop offset="1" stopColor="var(--part-metal-dark)"/></linearGradient>
   <linearGradient id={`${id}-graphite`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="var(--part-graphite-light)"/><stop offset="1" stopColor="var(--part-graphite-dark)"/></linearGradient>
   <linearGradient id={`${id}-paper`}><stop stopColor="var(--part-paper-dark)"/><stop offset=".35" stopColor="var(--part-paper-light)"/><stop offset="1" stopColor="var(--part-paper-dark)"/></linearGradient>
   <linearGradient id={`${id}-blue`} x1="0" y1="0" x2="1" y2="1"><stop stopColor="var(--part-blue-light)"/><stop offset="1" stopColor="var(--part-blue-dark)"/></linearGradient>
   <linearGradient id={`${id}-ceramic`}><stop stopColor="var(--part-metal-mid)"/><stop offset=".4" stopColor="var(--part-ceramic)"/><stop offset="1" stopColor="var(--part-metal-mid)"/></linearGradient>
  </defs>
  <ellipse cx="174" cy="142" rx="126" ry="8" fill="var(--part-shadow)"/>
  {kind==='brakes'?<>
   <g opacity=".8" transform="translate(15 0)">
    <ellipse cx="80" cy="80" rx="53" ry="62" fill="var(--part-metal-dark)"/>
    <ellipse cx="75" cy="77" rx="53" ry="62" fill={paint('metal')} stroke="var(--part-metal-dark)"/>
    <ellipse cx="75" cy="77" rx="43" ry="52" stroke="var(--part-ceramic)" opacity=".7"/>
    <ellipse cx="75" cy="77" rx="27" ry="33" fill={paint('graphite')}/><ellipse cx="75" cy="77" rx="21" ry="27" fill={paint('metal')}/><ellipse cx="75" cy="77" rx="10" ry="13" fill="var(--part-graphite-dark)"/>
    {[0,1,2,3,4].map(n=><ellipse key={n} cx={75+17*Math.sin(n*Math.PI*2/5)} cy={77-22*Math.cos(n*Math.PI*2/5)} rx="3" ry="4" fill="var(--part-graphite-dark)"/>)}
    <path d="m52 36-6 10m51-6 7 10m8 43-9 8m-54 8-7-11" stroke="var(--part-metal-dark)" strokeWidth="2"/>
   </g>
   <g className="diagram-selected">
    <path d="M151 48q27-24 58-6l-10 83q-27 17-56-2z" fill="var(--part-accent-soft)" stroke="var(--part-accent)" strokeWidth="2"/>
    <path d="M157 52q23-18 45-6l-9 73q-20 12-44-1z" fill={paint('graphite')}/>
    <path d="m156 82 40 2" stroke="var(--part-graphite-dark)" strokeWidth="4"/>
    <path d="M220 30q28-23 60-5l-11 83q-27 17-56-2z" fill="var(--part-accent-soft)" stroke="var(--part-accent)" strokeWidth="2"/>
    <path d="M226 34q23-17 46-6l-9 74q-21 12-44-1z" fill={paint('graphite')}/><path d="m225 65 41 2" stroke="var(--part-graphite-dark)" strokeWidth="4"/>
    <path d="m158 55 36-9m34-9 35-8" stroke="var(--part-graphite-light)" strokeWidth="2"/>
   </g>
  </>:kind==='filter'?<g className="diagram-selected">
   <path d="m61 63 132-42 89 47v49l-132 36-89-44z" fill="var(--part-orange-dark)"/>
   <path d="m61 63 132-42 89 47-132 41z" fill="var(--part-orange-light)" stroke="var(--part-orange-dark)" strokeWidth="2"/>
   <path d="m75 65 116-36 77 40-117 35z" fill="var(--part-paper-dark)"/>
   {Array.from({length:14},(_,i)=><path key={i} d={`m${80+i*8} ${64-i*2.5} 72 37-5 4-72-37z`} fill={paint('paper')}/>)}
   <path d="m70 81 80 39 123-35v23l-123 35-80-39z" fill={paint('paper')}/>
   {Array.from({length:15},(_,i)=><path key={i} d={`m${155+i*8} ${120-i*2.3} 0 19`} stroke="var(--part-paper-dark)" strokeWidth="3"/>)}
   <path d="m61 109 89 44 132-36" stroke="var(--part-accent)" strokeWidth="3"/>
  </g>:kind==='oilFilter'?<>
   <g opacity=".7"><ellipse cx="77" cy="112" rx="32" ry="15" fill="var(--part-metal-dark)"/><path d="M45 68v43c0 20 64 20 64 0V68" fill={paint('graphite')}/><ellipse cx="77" cy="68" rx="32" ry="15" fill={paint('metal')}/><ellipse cx="77" cy="68" rx="22" ry="9" fill="var(--part-graphite-dark)"/></g>
   <g className="diagram-selected"><path d="M137 44v78c0 25 70 25 70 0V44" fill={paint('paper')}/>{Array.from({length:10},(_,i)=><path key={i} d={`M${141+i*7} 52v73`} stroke="var(--part-paper-dark)" strokeWidth="2"/>)}<ellipse cx="172" cy="44" rx="35" ry="15" fill="var(--part-graphite-light)"/><ellipse cx="172" cy="44" rx="24" ry="9" fill={paint('paper')}/><ellipse cx="172" cy="44" rx="12" ry="6" fill="var(--part-graphite-dark)"/><path d="M137 123c0 24 70 24 70 0v9c-8 20-62 20-70 0z" fill="var(--part-accent)"/></g>
   <g opacity=".7"><path d="M238 41v13c0 19 61 19 61 0V41" fill={paint('graphite')}/><ellipse cx="269" cy="41" rx="31" ry="13" fill={paint('metal')}/><path d="m256 30 0-13 23 0v13" fill={paint('graphite')}/><ellipse cx="268" cy="17" rx="12" ry="5" fill="var(--part-metal-mid)"/></g>
  </>:kind==='battery'?<g className="diagram-selected">
   <path d="m91 57 114-22 53 30v65l-113 22-54-30z" fill={paint('graphite')} stroke="var(--part-graphite-dark)"/>
   <path d="m91 57 54 29 113-21-53-30z" fill="var(--part-graphite-light)"/>
   <path d="M145 86v66l113-22V65z" fill={paint('blue')}/>
   <path d="m158 99 85-16v35l-85 16z" fill="var(--part-ceramic)"/>
   <path d="m188 96-10 20 15-4-4 16 18-28-15 4z" fill="var(--part-orange-dark)"/>
   <path d="m117 53 0-18 17-3v18" fill="var(--part-red)"/><ellipse cx="125" cy="34" rx="9" ry="4" fill="var(--part-red)"/>
   <path d="m220 63 0-18 17-3v18" fill="var(--part-metal-dark)"/><ellipse cx="229" cy="44" rx="9" ry="4" fill="var(--part-metal-light)"/>
   <path d="m150 51 0-21 42-8 19 11v21" stroke="var(--part-graphite-dark)" strokeWidth="7"/>
   <path d="m145 152 113-22" stroke="var(--part-accent)" strokeWidth="3"/>
  </g>:kind==='fluid'?<g className="diagram-selected">
   <path d="M125 29h55v16l40 29v61q-48 18-100 0V65l5-17z" fill={paint('blue')} stroke="var(--part-blue-dark)" strokeWidth="2"/>
   <path d="M120 65h27l18-18h15l40 27-10 7-36-21-20 17h-34z" fill="var(--part-blue-light)"/>
   <path d="M176 62h10l18 14v16h-28z" fill="var(--part-graphite-dark)"/>
   <rect x="124" y="18" width="57" height="17" rx="4" fill={paint('graphite')}/>
   <path d="M130 87h40v40h-40z" fill="var(--part-ceramic)"/><path d="M150 92s-12 15-12 22a12 12 0 0 0 24 0c0-7-12-22-12-22" fill="var(--part-orange-dark)"/>
   <path d="M121 136q48 17 98-1" stroke="var(--part-accent)" strokeWidth="3"/>
  </g>:kind==='spark'?<g className="diagram-selected" transform="rotate(28 170 80)">
   <rect x="163" y="7" width="14" height="24" rx="5" fill={paint('metal')}/>
   <rect x="156" y="26" width="28" height="63" rx="8" fill={paint('ceramic')}/>
   {[36,45,54,63,72].map(y=><rect key={y} x="153" y={y} width="34" height="6" rx="3" fill={paint('ceramic')} stroke="var(--part-metal-mid)" strokeWidth=".5"/>)}
   <path d="m149 88 10-7h22l10 7v17l-11 6h-22l-9-6z" fill={paint('metal')} stroke="var(--part-metal-dark)"/>
   <rect x="158" y="107" width="24" height="30" rx="2" fill={paint('metal')}/>{[111,116,121,126,131].map(y=><path key={y} d={`m158 ${y} 24-3`} stroke="var(--part-metal-dark)" strokeWidth="1.5"/>)}
   <path d="M170 136v10m11-10v13h-11" stroke="var(--part-metal-dark)" strokeWidth="4"/>
   <path d="M153 86h34" stroke="var(--part-accent)" strokeWidth="3"/>
  </g>:<g className="diagram-selected" transform="rotate(24 170 80)">
   <rect x="164" y="12" width="12" height="119" rx="5" fill={paint('metal')}/><rect x="150" y="46" width="40" height="81" rx="7" fill={paint('blue')}/>
   {[39,51,63,75,87,99].map(y=><path key={y} d={`M143 ${y}q27-13 54 0v5q-27 13-54 0`} fill={paint('graphite')} stroke="var(--part-graphite-light)" strokeWidth="2"/>)}
   <path d="M145 112h50v10h-50z" fill="var(--part-accent)"/><ellipse cx="170" cy="15" rx="24" ry="7" fill={paint('graphite')}/><circle cx="170" cy="139" r="10" fill={paint('graphite')}/><circle cx="170" cy="139" r="4" fill="var(--part-metal-light)"/>
  </g>}
 </svg>;
}
