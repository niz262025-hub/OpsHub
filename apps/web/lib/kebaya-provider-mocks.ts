// Local test doubles only. These never authorize a hosted payment or shipment.
export type MockPaymentState = 'PENDING' | 'PAID' | 'FAILED' | 'CANCELLED';
export class MockAtome {
  private events = new Set<string>();
  private orders = new Map<string,{amount:number;state:MockPaymentState}>();
  create(order:string,amount:number) {
    if (!Number.isSafeInteger(amount) || amount<=0 || this.orders.has(order)) throw new Error('Invalid order');
    this.orders.set(order,{amount,state:'PENDING'});
  }
  confirm(order:string,amount:number,event:string,state:MockPaymentState) {
    const row=this.orders.get(order);
    if (!row || row.amount!==amount || !event) throw new Error('Mismatch');
    if (this.events.has(event)) return row.state;
    if (row.state!=='PENDING' && row.state!==state) throw new Error('Invalid transition');
    this.events.add(event); row.state=state; return state;
  }
}
export class MockEasyParcel {
  private shipments = new Map<string,{tracking:string;state:'CREATED'|'IN_TRANSIT'|'DELIVERED'|'FAILED'}>();
  rates(postcode:string,grams:number) {
    if (!/^\d{5}$/.test(postcode) || !Number.isInteger(grams) || grams<1) throw new Error('Invalid parcel');
    return [{courier:'MOCK',priceSen:800+Math.ceil(grams/1000)*100}];
  }
  create(key:string,courier:string) {
    if (!key || courier!=='MOCK') throw new Error('Invalid courier');
    const previous=this.shipments.get(key);
    if (previous && previous.state!=='FAILED') return previous;
    const row={tracking:'MOCK-'+key,state:'CREATED' as const};
    this.shipments.set(key,row); return row;
  }
  update(key:string,state:'IN_TRANSIT'|'DELIVERED'|'FAILED') {
    const row=this.shipments.get(key); if (!row) throw new Error('Shipment missing');
    row.state=state; return {...row};
  }
  label(key:string) {
    const row=this.shipments.get(key); if (!row) throw new Error('Shipment missing');
    return 'TEST LABEL '+row.tracking;
  }
}
