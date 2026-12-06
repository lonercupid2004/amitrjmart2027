export type FeaturedEntry = { id: string; productId: string; enabled: boolean; seconds: number; speech: 'auto'|'name'|'custom'|'off'; text: string };
export type StoreControls = { revision: number; goniCategories: Record<string, boolean>; featured: { enabled: boolean; managed: boolean; speechEnabled: boolean; rate: number; volume: number; language: 'customer'|'en-IN'|'hi-IN'|'gu-IN'; loop: boolean; entries: FeaturedEntry[] } };
export const defaultStoreControls = (): StoreControls => ({revision:0,goniCategories:{},featured:{enabled:true,managed:false,speechEnabled:true,rate:.9,volume:1,language:'customer',loop:true,entries:[]}});
export function validateStoreControls(value: any): StoreControls {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw Error('Invalid settings');
  const f=value.featured;
  if (!f || !Array.isArray(f.entries) || f.entries.length>200) throw Error('Up to 200 featured products are allowed');
  const num=(v:any,min:number,max:number)=>{if(typeof v!=='number'||!Number.isFinite(v)||v<min||v>max)throw Error(`Value must be between ${min} and ${max}`);return v};
  const bool=(v:any)=>{if(typeof v!=='boolean')throw Error('Invalid switch value');return v};
  const categories:Record<string,boolean>={};
  if(!value.goniCategories || Array.isArray(value.goniCategories) || typeof value.goniCategories!=='object')throw Error('Invalid category settings');
  for (const [category, enabled] of Object.entries(value.goniCategories)) {
    const key = category.trim().toLowerCase();
    if (!key || category.length > 160 || ["__proto__", "constructor", "prototype"].includes(key)) {
      throw Error("Invalid category");
    }
    categories[key] = bool(enabled);
  }
  const ids=new Set<string>(), products=new Set<string>();
  const entries=f.entries.map((e:any)=>{if(!e||typeof e.id!=='string'||!e.id||e.id.length>100||ids.has(e.id)||typeof e.productId!=='string'||!e.productId||products.has(e.productId))throw Error('Choose each product only once');ids.add(e.id);products.add(e.productId);if(!['auto','name','custom','off'].includes(e.speech))throw Error('Invalid speech mode');if(typeof e.text!=='string'||e.text.length>500)throw Error('Speech text must be at most 500 characters');return {id:e.id,productId:e.productId,enabled:bool(e.enabled),seconds:num(e.seconds,3,120),speech:e.speech,text:e.text}});
  if(!['customer','en-IN','hi-IN','gu-IN'].includes(f.language))throw Error('Invalid speech language');
  return {revision:num(value.revision,0,Number.MAX_SAFE_INTEGER),goniCategories:categories,featured:{enabled:bool(f.enabled),managed:bool(f.managed),speechEnabled:bool(f.speechEnabled),rate:num(f.rate,.5,2),volume:num(f.volume,0,1),language:f.language,loop:bool(f.loop),entries}};
}
export function goniVisible(product:any, controls:StoreControls):boolean {
  if(product.goniVisibility==='hide')return false;
  if(product.goniVisibility==='show')return true;
  const key=String(product.category||'').trim().toLowerCase();
  if(Object.prototype.hasOwnProperty.call(controls.goniCategories,key))return controls.goniCategories[key];
  return /\b(?:rice|chawal|chaval|besan|wheat|atta|aata|flour|gehun|gehu)\b|ચોખા|બેસન|બેસણ|ઘઉં|લોટ|चावल|बेसन|गेहूँ|गेहूं|आटा/.test(key) && product.goniEnabled!==false;
}

export function goniAllowedByStoreControls(
  product: { category: string; goniVisibility?: string },
  controls: StoreControls
): boolean {
  if (product.goniVisibility === "hide") return false;
  if (product.goniVisibility === "show") return true;
  const key = product.category.trim().toLowerCase();
  return !Object.hasOwn(controls.goniCategories, key) || controls.goniCategories[key];
}
export function packetPaymentPrices(product:any) {
  const p=product.descriptionPaymentPrices;
  const count=!/^(kg|kgs|kilogram|kilograms|gm|g|gram|grams|l|ltr|litre|liter|litres|liters|ml)$/i.test(String(product.unit||'').trim());
  const dual=count && product.paymentPriceDisplay!=='single' && p?.source==='tally-description' && Number.isFinite(p.card) && p.card>0 && Number.isFinite(p.upi) && p.upi>0;
  return {dualPaymentPricing:!!dual,cashPrice:dual?p.card:0,upiPrice:dual?p.upi:0};
}
