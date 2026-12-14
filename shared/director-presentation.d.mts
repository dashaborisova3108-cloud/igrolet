type Style={sun:number;fill:number;ground:[number,number,number];wash:number;fog:number;angle:[number,number,number];textureMix:number};
export const styles:Record<string,Style>;
type TextureInfo={file:string;normalFile:string|null;normal?:string;source:string;label:string;license:string;authors:string;slug:string;style:string;changes:string};
export function textureInfo(id?:string):TextureInfo|null;
