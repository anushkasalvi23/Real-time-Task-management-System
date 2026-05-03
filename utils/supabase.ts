import { createClient } from "@supabase/supabase-js";

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "https://yhkkmnoqffpfoxtnctrc.supabase.co";
const supabaseKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY || "";

export const supabase = createClient(supabaseUrl, supabaseKey, {
 auth: {
    flowType: 'implicit',
    autoRefreshToken: true,
    detectSessionInUrl: true,
    persistSession: true,
  },
  db: {
    schema: 'public',
  },
});

// Vector extension configuration
export const enableVectorExtension = async () => {
  await supabase.rpc('create_extension', { extname: 'vector' });
};