// UI-only fixture copied into a new loopback build by admin-layout-local.mjs.
// Never part of application deployment source or an authentication test.
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { AdminShell } from '@/components/admin/AdminShell';
import { DivisionsAdmin } from '@/components/admin/DivisionsAdmin';
import { EditorialAdmin } from '@/components/admin/EditorialAdmin';
import { ADMIN_SECTIONS, adminDocumentTitle, isAdminSection } from '@/lib/admin/contracts';
import { projectContentRecord } from '@/lib/admin/editorial-records';
import { LEGACY_DOCUMENTATION_IMAGES } from '@/lib/admin/editorial-validation';

async function noLogout() { 'use server'; }
export async function generateMetadata({params}:{params:Promise<{section?:string[]}>}) {
  return {title:adminDocumentTitle((await params).section)};
}
const version='2026-12-22T00:00:00Z';
const common={updated_at:version,status:'draft',sort_order:10};
const examples={
  pengurus:{...common,id:'layout-member',name:'Pengurus contoh',role:'Jabatan contoh',photo_asset_id:null},
  riset:{...common,id:'layout-research',category:'Contoh',date:'2026-12-22',title:'Riset contoh',description:'Ringkasan untuk pengujian tampilan.',author:'Penulis contoh',action_label:'Baca riset',link_url:null,file_asset_id:null,cover_asset_id:null,article_body:null},
  dokumentasi:{...common,id:'layout-documentation',alt:'Gambar contoh untuk uji tampilan',caption:null,image_asset_id:null,image_path:LEGACY_DOCUMENTATION_IMAGES[0]},
};

export default async function LayoutFixture({params}:{params:Promise<{section?:string[]}>}) {
  if(process.env.ADMIN_LAYOUT_FIXTURE!=='loopback-only'||process.env.VERCEL||process.env.NEXT_PUBLIC_SUPABASE_URL) {
    throw new Error('UI fixture is restricted to the isolated loopback build');
  }
  const {section}=await params;
  if(section&&(section.length!==1||!isAdminSection(section[0])))notFound();
  const active=section?.[0]&&isAdminSection(section[0])?section[0]:null;
  const title=ADMIN_SECTIONS.find((item)=>item.id===active)?.title??'Ringkasan';
  return <div data-layout-fixture="true"><AdminShell activeSection={active} logoutAction={noLogout}>
    <section className="admin-page"><h2>{title}</h2>
      {active==='divisi'?<DivisionsAdmin divisions={[{id:'layout-division',title:'Divisi contoh',description:'Deskripsi untuk pengujian tampilan.',icon:'users',highlight:false,status:'draft',sortOrder:10,version}]} />:
        active?<EditorialAdmin section={active} records={[projectContentRecord(active,examples[active])]} assets={[]} />:
          <div className="admin-overview">{ADMIN_SECTIONS.map((item)=><Link key={item.id} href={item.href}><span>{item.label}</span><span>Kelola</span></Link>)}</div>}
    </section>
  </AdminShell></div>;
}
