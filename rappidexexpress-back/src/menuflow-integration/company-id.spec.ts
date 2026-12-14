import {canonicalCompanyId,companyIdQuery} from './company-id';
describe('Menu Flow company ID',()=>{
  it('normalizes valid ids and rejects other data and regex metacharacters',()=>{
    expect(canonicalCompanyId(' AAAAAAAAAAAAAAAAAAAAAAAA ')).toBe('a'.repeat(24));
    for(const value of [undefined,null,{},'a.*','a'.repeat(23),'g'.repeat(24)])expect(companyIdQuery(value)).toBeNull();
    expect(companyIdQuery('A'.repeat(24))).toEqual({$regex:'^'+'a'.repeat(24)+'$',$options:'i'});
  });
});
