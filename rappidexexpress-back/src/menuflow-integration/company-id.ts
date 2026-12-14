// Menu Flow uses MongoDB ObjectIds. Accept historical uppercase IDs without
// equating unrelated values or allowing a user-controlled regular expression.
export function canonicalCompanyId(value:unknown):string|null{
  const id=typeof value==='string'?value.trim().toLowerCase():'';
  return /^[0-9a-f]{24}$/.test(id)?id:null;
}
export function companyIdQuery(value:unknown){
  const id=canonicalCompanyId(value);
  if(!id)return null;
  return {$regex:'^'+id+'$',$options:'i'};
}
