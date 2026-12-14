export const wearables = ['none','scarf','hat','crown','glasses','cape','backpack','bow','antennae','ears','wings'];
export const lookSchema = {
  type:'object', additionalProperties:false, required:['applied','color','accent','accessory','width','height'],
  properties:{
    applied:{type:'boolean'}, color:{type:'string',pattern:'^(original|#[0-9A-Fa-f]{6})$'},
    accent:{type:'string',pattern:'^#[0-9A-Fa-f]{6}$'},
    accessory:{type:'string',enum:wearables}, width:{type:'number',minimum:.78,maximum:1.25},
    height:{type:'number',minimum:.78,maximum:1.25},
  },
};
export const defaultLook = {applied:true,color:'original',accent:'#EF476F',accessory:'none',width:1,height:1};
