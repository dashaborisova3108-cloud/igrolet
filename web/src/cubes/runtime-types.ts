export type CubeControls = {
  keys:Set<string>;
  stage:(current:number,total:number)=>void;
  message:(text:string)=>void;
  finish:(text:string)=>void;
};
export type CubeRuntime = {
  update(dt:number):void;
  draw(context:CanvasRenderingContext2D):void;
  pointer(x:number,y:number):void;
  key(key:string):void;
  help():string;
};
