import { prisma } from "./db";
import { sandbox } from "./safepay";
import { z } from "zod";

// Display aliases only. Partner IDs remain stable in reports and filters.
const partnerNames:Record<string,string> = { yarrowweddings:"Yarrow Weddings" };

export const filters = z.object({
  days: z.enum(["1","7","30","90"]).default("30"),
  partner: z.string().regex(/^[a-z][a-z0-9]{0,39}$/).optional(),
  mode: z.enum(["live","sandbox","unknown"]).default("live"),
  stage: z.enum(["all","inactive","unpaid","paid","sandbox","active","browsing"]).default("all"),
  page: z.coerce.number().int().min(1).max(100000).default(1),
});
type Summary = {
  partner: string | null; sessions:number; previews:number; carts:number; checkouts:number;
  inactive:number; paid:number; revenue:number; tests:number; orders:number;
};
type Journey = {
  partner:string; session:string; clientName:string|null; account:string|null; gallery:string|null; creator:string|null;
  started:string; latest:string; stage:string; count:number;
  mode:string;
  events:{quantity:number|null; estimate:number|null; catalog:number|null;at:string; name:string; device:string|null; photo:string|null; size:string|null; moulding:string|null}[];
  orders:{code:string; status:string; test:boolean; amount:number; verified:string|null; created:string}[];
};
export type Report = { labels:Record<string,string>; counts:Record<string,number>; summary:Summary; partners:Summary[]; journeys:Journey[]; matches:number };

export async function partnerReport({days,partner,stage,page,mode}:z.infer<typeof filters>) {
  // Use latest server receipt for inclusion and inactivity. Keep earlier steps in the journey.
  const [row] = await prisma.$queryRaw<{report:Report}[]>`
    WITH recent AS (
      SELECT DISTINCT partner,session_id FROM "PartnerEvent"
      WHERE received_at >= now() - ${Number(days)} * interval '1 day'
    ), visits AS (
      SELECT e.partner,e.session_id,min(e.occurred_at) started,max(e.occurred_at) latest,
        max(e.received_at) seen,count(*) n,max(account_ref) account,max(gallery_ref) gallery,max(creator_ref) creator,
        CASE WHEN bool_or(environment='sandbox') THEN 'sandbox'
          WHEN bool_and(environment='live') THEN 'live' ELSE 'unknown' END source_mode,
        bool_or(event='preview_ready') preview,bool_or(event='cart_added') cart,
        bool_or(event='checkout_started') checkout
      FROM recent JOIN "PartnerEvent" e USING(partner,session_id)
      GROUP BY e.partner,e.session_id
    ), attributed AS (
      SELECT DISTINCT ON (o.id) e.partner,e.session_id,o."orderCode" code,o.status,o."totalPkr" amount,
        o."createdAt" AT TIME ZONE 'UTC' created,o."paymentVerifiedAt" AT TIME ZONE 'UTC' verified,
        coalesce(o."paymentProvider"=${sandbox},false) test
      FROM "PartnerEvent" e JOIN "Order" o
        ON e.partner=o."partnerSource" AND e.checkout_hash=o."partnerCheckoutHash"
      WHERE e.event='checkout_submitted'
      ORDER BY o.id,e.received_at,e.id
    ), sales AS (
      SELECT partner,session_id,bool_or(test) has_test,
        count(*) FILTER(WHERE verified IS NOT NULL AND NOT test) paid,
        count(*) FILTER(WHERE verified IS NOT NULL AND test) tests,
        sum(amount) FILTER(WHERE verified IS NOT NULL AND NOT test) revenue,
        jsonb_agg(jsonb_build_object('code',code,'status',status,'amount',amount,'test',test,
          'verified',verified,'created',created) ORDER BY created) orders
      FROM attributed GROUP BY partner,session_id
    ), combined AS (
      SELECT v.*,CASE WHEN s.has_test THEN 'sandbox' WHEN s.orders IS NOT NULL THEN 'live'
        ELSE source_mode END mode,s.paid,s.tests,s.revenue,s.orders,
        CASE WHEN s.paid>0 THEN 'paid' WHEN s.tests>0 THEN 'sandbox'
          WHEN s.orders IS NOT NULL THEN 'unpaid'
          WHEN checkout AND seen < now()-interval '30 minutes' THEN 'inactive'
          WHEN checkout THEN 'active' ELSE 'browsing' END stage
      FROM visits v LEFT JOIN sales s USING(partner,session_id)
    ), classified AS (
      SELECT * FROM combined WHERE mode=${mode}
    ), totals AS (
      SELECT partner,count(*) sessions,count(*) FILTER(WHERE preview) previews,
        count(*) FILTER(WHERE cart) carts,count(*) FILTER(WHERE checkout) checkouts,
        count(*) FILTER(WHERE stage='inactive') inactive,count(*) FILTER(WHERE paid>0) paid,
        coalesce(sum(paid),0) orders,coalesce(sum(revenue),0) revenue,coalesce(sum(tests),0) tests
      FROM classified GROUP BY GROUPING SETS ((partner),())
    ), selected AS (
      SELECT * FROM classified WHERE (${partner ?? ""}='' OR partner=${partner ?? ""})
        AND (${stage}='all' OR stage=${stage})
    ), page AS (
      SELECT * FROM selected ORDER BY seen DESC,partner,session_id LIMIT 20 OFFSET ${(page-1)*20}
    )
    SELECT jsonb_build_object(
      'counts',(SELECT coalesce(jsonb_object_agg(mode,n),'{}') FROM (SELECT mode,count(*) n FROM combined GROUP BY mode) c),
      'summary',(SELECT to_jsonb(t) FROM totals t WHERE partner IS NULL),
      'partners',coalesce((SELECT jsonb_agg(t ORDER BY sessions DESC,partner) FROM totals t WHERE partner IS NOT NULL),'[]'),
      'matches',(SELECT count(*) FROM selected),
      'journeys',coalesce((SELECT jsonb_agg(jsonb_build_object(
        'clientName',(SELECT a.display_name FROM "PartnerAccount" a
          WHERE a.partner=p.partner AND a.account_ref=p.account),
        'mode',p.mode,'partner',p.partner,'session',left(p.session_id,12),'account',left(account,12),
        'gallery',left(gallery,12),'creator',left(creator,12),'started',started,'latest',latest,
        'stage',stage,'count',n,'orders',coalesce(orders,'[]'),
        'events',(SELECT jsonb_agg(t ORDER BY t.at) FROM (
          SELECT occurred_at AS at,event AS name,device,left(photo_ref,12) photo,size,
            coalesce(m.name,e.moulding) moulding,quantity,estimate_pkr estimate,
            CASE WHEN m.id IS NOT NULL THEN coalesce(r."framedPricePkr",f."framedPricePkr")::bigint * coalesce(quantity,1) END catalog
          FROM "PartnerEvent" e
          LEFT JOIN "FrameMoulding" m ON m.id=e.moulding
          LEFT JOIN "FrameSize" f ON f.code=e.size
          LEFT JOIN "MouldingSizeRule" r ON r."mouldingId"=m.id AND r."sizeId"=f.id
          WHERE e.partner=p.partner AND e.session_id=p.session_id
          ORDER BY occurred_at DESC,received_at DESC LIMIT 100
        ) t)) ORDER BY seen DESC,p.partner,p.session_id) FROM page p),'[]')
    ) report`;
  const labels = Object.fromEntries(row.report.partners.map(({partner})=>{
    const slug = partner!;
    return [slug,process.env["PARTNER_NAME_"+slug.toUpperCase()]?.trim() || (Object.hasOwn(partnerNames,slug) ? partnerNames[slug] : slug)];
  }));
  return {...row.report,labels};
}
