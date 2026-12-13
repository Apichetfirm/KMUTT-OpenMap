import {safeURL,validDate} from './data.mjs';

export function validateBuildingAppearance(records,codes) {
 if(!Array.isArray(records))return ['Building appearance must be an array'];
 const known=new Set(codes),seen=new Set(),errors=[];
 for(const entry of records){
   if(!known.has(entry?.id)||seen.has(entry.id)){
     errors.push(`Unknown or duplicate appearance ID: ${entry?.id}`);continue;
   }
   const {id,facade,roof,accent,sign_text,source,checked_on}=entry;
   seen.add(id);
   const colors=[facade,roof,accent];
   if(colors.some(color=>color!=null&&(typeof color!=='string'||!/^#[0-9a-f]{6}$/i.test(color)))){
     errors.push(`${id}: facade, roof and accent must be six-digit hex colors`);
   }
   if(sign_text!=null&&(typeof sign_text!=='string'||!sign_text.trim()||sign_text.length>48||/[\u0000-\u001f\u007f]/.test(sign_text))){
     errors.push(`${id}: sign_text must be a single line of 1–48 characters`);
   }
   if(source!=null&&(typeof source!=='string'||!safeURL(source)||!validDate(checked_on)||
      ![...colors,sign_text].some(value=>value!=null))){
     errors.push(`${id}: appearance needs a public photo URL, a check date and a value`);
   }
 }
 return errors;
}

export function sourcedBuildingAppearances(records,codes) {
 if(validateBuildingAppearance(records,codes).length)return [];
 return records.filter(entry=>entry.source);
}
