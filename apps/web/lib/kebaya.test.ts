import { describe, it, expect } from 'vitest';
import { createHash } from 'node:crypto';
import { validCart, checkoutItems, formatMYR } from './kebaya';
import { validToyyibHash, ringgitToSen, verifiedToyyibTransaction } from './kebaya-toyyib';
import { MockAtome, MockEasyParcel } from './kebaya-provider-mocks';
const item={variantId:'11111111-1111-4111-8111-111111111111',name:'Kebaya',size:'M',colour:'Red',priceSen:12000,quantity:2};
describe('Kebaya cart',()=>{
  it('strips display prices before checkout',()=>expect(checkoutItems([item])).toEqual([{variant_id:item.variantId,quantity:2}]));
  it('rejects invalid quantities and duplicate variants',()=>{
    expect(validCart([item])).toBe(true);
    expect(validCart([item,item])).toBe(false);
    expect(validCart([{...item,quantity:0}])).toBe(false);
  });
  it('formats ringgit in sen',()=>expect(formatMYR(12550)).toBe('RM 125.50'));
});
describe('ToyyibPay verification',()=>{
  it('checks the documented callback hash',()=>{
    const hash=createHash('md5').update('secret1orderrefok').digest('hex');
    expect(validToyyibHash('secret','1','order','ref',hash)).toBe(true);
    expect(validToyyibHash('secret','3','order','ref',hash)).toBe(false);
    expect(validToyyibHash('secret','1','order','ref',hash+'xx')).toBe(false);
  });
  it('parses amounts without accepting malformed values',()=>{
    expect(ringgitToSen('12.50')).toBe(1250);
    expect(ringgitToSen('12.509')).toBeNull();
  });
  it('requires matching server transaction and amount',()=>{
    const rows=[{billExternalReferenceNo:'order',billpaymentAmount:'12.50',billpaymentStatus:'1'}];
    expect(verifiedToyyibTransaction(rows,'order',1250)).toBe('PAID');
    expect(verifiedToyyibTransaction(rows,'other',1250)).toBeNull();
    expect(verifiedToyyibTransaction(rows,'order',1251)).toBeNull();
    expect(verifiedToyyibTransaction([{...rows[0],billpaymentStatus:'2'}],'order',1250)).toBeNull();
    expect(verifiedToyyibTransaction([{...rows[0],billpaymentStatus:'3'},...rows],'order',1250)).toBe('PAID');
    expect(verifiedToyyibTransaction([{...rows[0],billpaymentStatus:'3'}],'order',1250)).toBe('FAILED');
  });
});
describe('Atome local test double',()=>{
  it.each(['PAID','FAILED','CANCELLED'] as const)('handles %s and duplicate events',state=>{
    const p=new MockAtome();p.create('a',500);
    expect(p.confirm('a',500,'pending','PENDING')).toBe('PENDING');
    expect(()=>p.confirm('a',501,'bad',state)).toThrow();
    expect(p.confirm('a',500,'event',state)).toBe(state);
    expect(p.confirm('a',500,'event',state)).toBe(state);
  });
});
describe('EasyParcel local test double',()=>{
  it('quotes, creates, tracks and retries a failed shipment',()=>{
    const p=new MockEasyParcel();
    expect(p.rates('50000',1000)[0].priceSen).toBe(900);
    expect(p.create('a','MOCK').tracking).toBe('MOCK-a');
    expect(p.label('a')).toContain('MOCK-a');
    expect(p.update('a','FAILED').state).toBe('FAILED');
    expect(p.create('a','MOCK').state).toBe('CREATED');
    expect(p.update('a','DELIVERED').state).toBe('DELIVERED');
  });
});
