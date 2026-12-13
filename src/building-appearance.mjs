import {safeURL,validDate} from './data.mjs';

const confidenceLevels=['high','medium','low'];
const evidenceMethods=['photo_estimate','stated_in_source'];
export const facadeMaterials=['brick','concrete','glass','metal','plaster','stone','timber'];
const colors=['facade','roof','accent'];

export function validateBuildingAppearance(records,codes) {
  if(!Array.isArray(records))return ['Building appearance must be an array'];
  const known=new Set(codes),seen=new Set(),errors=[];
  for(const entry of records){
    if(!known.has(entry?.id)||seen.has(entry.id)){
      errors.push(`Unknown or duplicate appearance ID: ${entry?.id}`);
      continue;
    }
    const {id,facade_material,sign_text,distinctive_features,floors,estimated_height_m,height_source,source,checked_on,confidence,method}=entry;
    seen.add(id);
    if(colors.some(key=>entry[key]!=null&&(typeof entry[key]!=='string'||!/^#[0-9a-f]{6}$/i.test(entry[key])))){
      errors.push(`${id}: facade, roof and accent must be six-digit hex colors`);
    }
    if(facade_material!=null&&!facadeMaterials.includes(facade_material))errors.push(`${id}: unknown facade material`);
    if(sign_text!=null&&!singleLine(sign_text,48))errors.push(`${id}: sign_text must be a single line of 1–48 characters`);
    if(distinctive_features!=null&&(!Array.isArray(distinctive_features)||!distinctive_features.length||
      !distinctive_features.every(feature=>singleLine(feature,160))))errors.push(`${id}: distinctive_features must contain short single-line descriptions`);

    const hasFloors=floors!=null||estimated_height_m!=null||height_source!=null;
    if(hasFloors&&(!Number.isInteger(floors)||floors<1||floors>138||!Number.isFinite(estimated_height_m)||
      Math.abs(estimated_height_m-floors*3.6)>1e-8||height_source!=='photo_estimate')){
      errors.push(`${id}: floor-based height must equal floors × 3.6 m and use height_source photo_estimate`);
    }
    if(source==null)continue;
    const hasValue=hasFloors||[...colors.map(key=>entry[key]),facade_material,sign_text,distinctive_features].some(value=>value!=null);
    if(!Array.isArray(source)||!source.length||!source.every(url=>typeof url==='string'&&safeURL(url))||
      !validDate(checked_on)||!confidenceLevels.includes(confidence)||!evidenceMethods.includes(method)||!hasValue){
      errors.push(`${id}: appearance needs public source URLs, a check date, confidence, method and a value`);
    }
  }
  return errors;
}

function singleLine(value,maxLength) {
  return typeof value==='string'&&value.trim().length>0&&value.length<=maxLength&&!/[\u0000-\u001f\u007f]/.test(value);
}

export function sourcedBuildingAppearances(records,codes) {
  if(validateBuildingAppearance(records,codes).length)return [];
  return records.filter(entry=>entry.source);
}

export function appearanceHeight(building,appearance) {
  return building.building_height_m??appearance?.estimated_height_m;
}
