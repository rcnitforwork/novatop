import { getDictionary } from "@/i18n/get-dictionary";

// หน้าชั่วคราวสำหรับตรวจธีมและภาษา จะแทนด้วย Catalog ในเฟส 3
export default async function HomePage() {
  const dictionary = await getDictionary();

  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-2 p-6">
      <h1 className="text-h1 font-bold text-brand-primary">
        {dictionary.brand}
      </h1>
      <p className="text-body text-secondary">{dictionary.nav.home}</p>
    </main>
  );
}
