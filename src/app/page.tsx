import Link from "next/link";

export default function Home() {
  return (
    <main className="mx-auto max-w-2xl p-8">
      <h1 className="text-2xl font-semibold">Compose</h1>
      <p className="mt-2">
        <Link href="/playground" className="underline">
          Open the playground
        </Link>
      </p>
    </main>
  );
}
