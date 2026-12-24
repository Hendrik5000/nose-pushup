export const createServerFn=()=>{
  let validate=(i:any)=>i;
  const chain={
    middleware(){return chain},
    inputValidator(fn:any){validate=fn;return chain},
    handler(fn:any){return (data:any, context:any)=>fn({data:validate(data),context})}
  };return chain
};
