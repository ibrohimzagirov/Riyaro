/** Generated with built-in ImageGen. Prompts: docs/design/part-imagegen-prompts.json. */
export default function ColoredPartIllustration({kind,sizes="(max-width: 600px) 90vw, 600px"}:{kind:string;sizes?:string}){
 const assets:Record<string,string>={waterPump:'waterPump',brakes:'brakes',filter:'filter',oilFilter:'oilFilter',battery:'battery',fluid:'fluid',spark:'spark',suspension:'suspension'};
 const asset=assets[kind];
 if(!asset)return null;
 return <img className="part-illustration" src={`/images/parts/imagegen-v1/${asset}-400.webp`} srcSet={`/images/parts/imagegen-v1/${asset}-400.webp 400w, /images/parts/imagegen-v1/${asset}-1024.webp 1024w`} sizes={sizes} width={1536} height={1024} alt="" aria-hidden="true" decoding="async"/>;
}
