// Components V2: native containers, headings, visual separators, action rows and selects.
// A message cannot switch back to embeds after setting IS_COMPONENTS_V2.
export const v2Flag=32768;
export const textDisplay=content=>({type:10,content:String(content).slice(0,4000)});
export const section=(content,accessory)=>({type:9,components:[textDisplay(content)],accessory});
export const separator=(spacing=1)=>({type:14,divider:true,spacing});
export const button=(label,id,style=2,disabled=false)=>({type:2,label,custom_id:"tars:"+id,style,...(disabled?{disabled:true}:{})});
export const linkButton=(label,url)=>({type:2,label,url,style:5});
export const row=(...components)=>({type:1,components});
export const select=(id,placeholder,options)=>row({type:3,custom_id:"tars:"+id,placeholder,options:options.slice(0,25),min_values:1,max_values:1});
export const container=(accent_color,...components)=>({type:17,accent_color,components});
export function v2(...components){return {flags:v2Flag,content:null,embeds:null,components,allowed_mentions:{parse:[]}};}
export const meter=(done,total)=>{const n=total?Math.max(0,Math.min(10,Math.round(done/total*10))):0;return "▰".repeat(n)+"▱".repeat(10-n);};
export const clean=s=>String(s??"").replace(/[\\`*_~|\[\]<>]/g,"\\$&").replace(/\r?\n/g," ").slice(0,300);
// Convert the original structured views to V2, keeping native action IDs.
export function upgradeView(message){
  if(message.flags&v2Flag)return message;
  const cards=(message.embeds??[]).map(e=>{
    const fields=(e.fields??[]).map(f=>`**${f.name}**\n${f.value}`);
    const group=[];for(let i=0;i<fields.length;i+=3)group.push(textDisplay(fields.slice(i,i+3).join("\n\n")));
    return container(e.color??0x5865F2,textDisplay(`## ${e.title}\n${e.description??""}`),...(group.length?[separator(),...group]:[]));
  });
  return v2(...cards,...(message.components?.length?[container(0x64748B,textDisplay("-# TARS · Navigation"),...message.components)]:[]));
}

// If Discord rejects a rich payload, retain its result text in a much simpler
// V2 card. This also works when editing a message already using V2.
export function fallbackView(view){
  const collect=components=>(components??[]).flatMap(c=>c.type===10?[c.content]:collect(c.components));
  const summary=collect(view?.components).filter(s=>typeof s==="string").join("\n\n").slice(0,3500)||"Open TARS again to check the current status.";
  return v2(container(0x64748B,textDisplay(summary),separator(),textDisplay("-# The interactive layout could not be displayed."),row(button("Home","home",1))));
}
