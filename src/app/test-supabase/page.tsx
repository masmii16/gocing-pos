
import { createClient } from "@/lib/supabase/server";

export default async function TestSupabasePage() {
  const supabase = await createClient();

  const { data, error } = await supabase
    .from("categories")
    .select("*")
    .limit(5);

  return (
    <main className="min-h-screen p-10">
      <h1 className="text-2xl font-bold">
        Supabase Connection Test
      </h1>

      {error ? (
        <pre className="mt-4 text-red-600">
          {error.message}
        </pre>
      ) : (
        <pre className="mt-4">
          {JSON.stringify(data, null, 2)}
        </pre>
      )}
    </main>
  );
}