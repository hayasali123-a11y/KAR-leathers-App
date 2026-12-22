// Database types for the public schema.
export type Database = {
  public: {
    Tables: {
      profiles: {
        Row: { id: string; email: string | null; full_name: string | null; created_at: string };
        Insert: { id: string; email?: string | null; full_name?: string | null };
        Update: Partial<{ email: string | null; full_name: string | null }>;
      };
    };
    Views: Record<string, never>;
    Functions: Record<string, never>;
    Enums: Record<string, never>;
    CompositeTypes: Record<string, never>;
  };
};
