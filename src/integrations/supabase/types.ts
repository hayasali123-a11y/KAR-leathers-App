export type Json =
  | string
  | number
  | boolean
  | null
  | { [key: string]: Json | undefined }
  | Json[]

export type Database = {
  // Allows to automatically instantiate createClient with right options
  // instead of createClient<Database, { PostgrestVersion: 'XX' }>(URL, KEY)
  __InternalSupabase: {
    PostgrestVersion: "14.5"
  }
  public: {
    Tables: {
      app_settings: {
        Row: {
          created_at: string
          key: string
          updated_at: string
          updated_by: string | null
          value: NonNullable<Json>
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          key: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Update: {
          created_at?: string
          key?: string
          updated_at?: string
          updated_by?: string | null
          value?: NonNullable<Json>
        }
        Relationships: []
      }
      bank_reconciliation_items: {
        Row: {
          amount: number
          batch_id: string
          created_at: string
          description: string
          difference: number
          id: string
          matched_id: string | null
          matched_kind: string | null
          note: string | null
          reference: string | null
          status: string
          transaction_date: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          batch_id: string
          created_at?: string
          description: string
          difference?: number
          id: string
          matched_id?: string | null
          matched_kind?: string | null
          note?: string | null
          reference?: string | null
          status?: string
          transaction_date: string
          updated_at?: string
        }
        Update: {
          amount?: number
          batch_id?: string
          created_at?: string
          description?: string
          difference?: number
          id?: string
          matched_id?: string | null
          matched_kind?: string | null
          note?: string | null
          reference?: string | null
          status?: string
          transaction_date?: string
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "bank_reconciliation_items_batch_id_fkey"
            columns: ["batch_id"]
            isOneToOne: false
            referencedRelation: "bank_reconciliations"
            referencedColumns: ["id"]
          },
        ]
      }
      bank_reconciliations: {
        Row: {
          completed_at: string | null
          created_at: string
          created_by: string | null
          credit_total: number
          debit_total: number
          id: string
          matched_count: number
          name: string
          statement_date: string
          status: string
          unmatched_count: number
        }
        ComputedFields: never
        Insert: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          credit_total?: number
          debit_total?: number
          id?: string
          matched_count?: number
          name: string
          statement_date: string
          status?: string
          unmatched_count?: number
        }
        Update: {
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          credit_total?: number
          debit_total?: number
          id?: string
          matched_count?: number
          name?: string
          statement_date?: string
          status?: string
          unmatched_count?: number
        }
        Relationships: []
      }
      customers: {
        Row: {
          address: string | null
          created_at: string
          created_by: string | null
          email: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
          place: string | null
          town: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
          place?: string | null
          town?: string | null
          updated_at?: string
        }
        Update: {
          address?: string | null
          created_at?: string
          created_by?: string | null
          email?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
          place?: string | null
          town?: string | null
          updated_at?: string
        }
        Relationships: []
      }
      day_closes: {
        Row: {
          bank_total: number
          cash_total: number
          closed_at: string
          closed_by: string | null
          closing_balance: number
          day: string
          denominations: Json | null
          digital_total: number
          net_total: number
          note: string | null
          opening_balance: number
          total_expenses: number
          total_sales: number
        }
        ComputedFields: never
        Insert: {
          bank_total?: number
          cash_total?: number
          closed_at?: string
          closed_by?: string | null
          closing_balance?: number
          day: string
          denominations?: Json | null
          digital_total?: number
          net_total?: number
          note?: string | null
          opening_balance?: number
          total_expenses?: number
          total_sales?: number
        }
        Update: {
          bank_total?: number
          cash_total?: number
          closed_at?: string
          closed_by?: string | null
          closing_balance?: number
          day?: string
          denominations?: Json | null
          digital_total?: number
          net_total?: number
          note?: string | null
          opening_balance?: number
          total_expenses?: number
          total_sales?: number
        }
        Relationships: []
      }
      expenses: {
        Row: {
          amount: number
          amount_paid: number
          category: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          customer_name: string | null
          description: string
          entry_date: string
          id: string
          kind: Database["public"]["Enums"]["ledger_kind"]
          notes: string | null
          paid_at: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_status: string
          received: boolean
          vendor: string | null
        }
        ComputedFields: never
        Insert: {
          amount: number
          amount_paid?: number
          category?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          customer_name?: string | null
          description: string
          entry_date?: string
          id?: string
          kind?: Database["public"]["Enums"]["ledger_kind"]
          notes?: string | null
          paid_at?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_status?: string
          received?: boolean
          vendor?: string | null
        }
        Update: {
          amount?: number
          amount_paid?: number
          category?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          customer_name?: string | null
          description?: string
          entry_date?: string
          id?: string
          kind?: Database["public"]["Enums"]["ledger_kind"]
          notes?: string | null
          paid_at?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_status?: string
          received?: boolean
          vendor?: string | null
        }
        Relationships: [
          {
            foreignKeyName: "expenses_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
        ]
      }
      inventory_items: {
        Row: {
          category: string | null
          cost_price: number
          created_at: string
          id: string
          is_active: boolean
          name: string
          quantity: number
          reorder_level: number
          sku: string | null
          unit_price: number
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          category?: string | null
          cost_price?: number
          created_at?: string
          id?: string
          is_active?: boolean
          name: string
          quantity?: number
          reorder_level?: number
          sku?: string | null
          unit_price?: number
          updated_at?: string
        }
        Update: {
          category?: string | null
          cost_price?: number
          created_at?: string
          id?: string
          is_active?: boolean
          name?: string
          quantity?: number
          reorder_level?: number
          sku?: string | null
          unit_price?: number
          updated_at?: string
        }
        Relationships: []
      }
      profiles: {
        Row: {
          created_at: string
          display_name: string | null
          email: string | null
          id: string
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id: string
          updated_at?: string
        }
        Update: {
          created_at?: string
          display_name?: string | null
          email?: string | null
          id?: string
          updated_at?: string
        }
        Relationships: []
      }
      purchase_payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          method: Database["public"]["Enums"]["payment_method"]
          note: string | null
          paid_at: string
          purchase_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          note?: string | null
          paid_at?: string
          purchase_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          note?: string | null
          paid_at?: string
          purchase_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "purchase_payments_purchase_id_fkey"
            columns: ["purchase_id"]
            isOneToOne: false
            referencedRelation: "expenses"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_items: {
        Row: {
          id: string
          item_id: string | null
          line_total: number
          name: string
          quantity: number
          sale_id: string
          unit_price: number
        }
        ComputedFields: never
        Insert: {
          id?: string
          item_id?: string | null
          line_total: number
          name: string
          quantity: number
          sale_id: string
          unit_price: number
        }
        Update: {
          id?: string
          item_id?: string | null
          line_total?: number
          name?: string
          quantity?: number
          sale_id?: string
          unit_price?: number
        }
        Relationships: [
          {
            foreignKeyName: "sale_items_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sale_items_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      sales: {
        Row: {
          amount_paid: number
          created_at: string
          created_by: string | null
          customer_id: string | null
          customer_name: string | null
          discount: number
          id: string
          note: string | null
          paid_at: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          payment_status: string
          subtotal: number
          token_id: string | null
          total: number
        }
        ComputedFields: never
        Insert: {
          amount_paid?: number
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          customer_name?: string | null
          discount?: number
          id?: string
          note?: string | null
          paid_at?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_status?: string
          subtotal?: number
          token_id?: string | null
          total?: number
        }
        Update: {
          amount_paid?: number
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          customer_name?: string | null
          discount?: number
          id?: string
          note?: string | null
          paid_at?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          payment_status?: string
          subtotal?: number
          token_id?: string | null
          total?: number
        }
        Relationships: [
          {
            foreignKeyName: "sales_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "sales_token_id_fkey"
            columns: ["token_id"]
            isOneToOne: false
            referencedRelation: "tokens"
            referencedColumns: ["id"]
          },
        ]
      }
      sale_payments: {
        Row: {
          amount: number
          created_at: string
          created_by: string | null
          id: string
          method: Database["public"]["Enums"]["payment_method"]
          note: string | null
          paid_at: string
          sale_id: string
        }
        ComputedFields: never
        Insert: {
          amount: number
          created_at?: string
          created_by?: string | null
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          note?: string | null
          paid_at?: string
          sale_id: string
        }
        Update: {
          amount?: number
          created_at?: string
          created_by?: string | null
          id?: string
          method?: Database["public"]["Enums"]["payment_method"]
          note?: string | null
          paid_at?: string
          sale_id?: string
        }
        Relationships: [
          {
            foreignKeyName: "sale_payments_sale_id_fkey"
            columns: ["sale_id"]
            isOneToOne: false
            referencedRelation: "sales"
            referencedColumns: ["id"]
          },
        ]
      }
      stock_movements: {
        Row: {
          change: number
          created_at: string
          created_by: string | null
          id: string
          item_id: string
          note: string | null
          reason: Database["public"]["Enums"]["stock_reason"]
        }
        ComputedFields: never
        Insert: {
          change: number
          created_at?: string
          created_by?: string | null
          id?: string
          item_id: string
          note?: string | null
          reason: Database["public"]["Enums"]["stock_reason"]
        }
        Update: {
          change?: number
          created_at?: string
          created_by?: string | null
          id?: string
          item_id?: string
          note?: string | null
          reason?: Database["public"]["Enums"]["stock_reason"]
        }
        Relationships: [
          {
            foreignKeyName: "stock_movements_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      token_counters: {
        Row: {
          day: string
          last_no: number
        }
        ComputedFields: never
        Insert: {
          day: string
          last_no?: number
        }
        Update: {
          day?: string
          last_no?: number
        }
        Relationships: []
      }
      tokens: {
        Row: {
          amount: number
          called_at: string | null
          category: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          customer_name: string | null
          customer_phone: string | null
          day: string
          id: string
          item_id: string | null
          notes: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          place: string | null
          priority: number
          quantity: number
          seq: number
          service: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["token_status"]
          token_no: string
          town: string | null
          updated_at: string
        }
        ComputedFields: never
        Insert: {
          amount?: number
          called_at?: string | null
          category?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          day?: string
          id?: string
          item_id?: string | null
          notes?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          place?: string | null
          priority?: number
          quantity?: number
          seq: number
          service?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["token_status"]
          token_no: string
          town?: string | null
          updated_at?: string
        }
        Update: {
          amount?: number
          called_at?: string | null
          category?: string | null
          completed_at?: string | null
          created_at?: string
          created_by?: string | null
          customer_id?: string | null
          customer_name?: string | null
          customer_phone?: string | null
          day?: string
          id?: string
          item_id?: string | null
          notes?: string | null
          payment_method?: Database["public"]["Enums"]["payment_method"]
          place?: string | null
          priority?: number
          quantity?: number
          seq?: number
          service?: string | null
          started_at?: string | null
          status?: Database["public"]["Enums"]["token_status"]
          token_no?: string
          town?: string | null
          updated_at?: string
        }
        Relationships: [
          {
            foreignKeyName: "tokens_customer_id_fkey"
            columns: ["customer_id"]
            isOneToOne: false
            referencedRelation: "customers"
            referencedColumns: ["id"]
          },
          {
            foreignKeyName: "tokens_item_id_fkey"
            columns: ["item_id"]
            isOneToOne: false
            referencedRelation: "inventory_items"
            referencedColumns: ["id"]
          },
        ]
      }
      user_roles: {
        Row: {
          created_at: string
          id: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          id?: string
          role: Database["public"]["Enums"]["app_role"]
          user_id: string
        }
        Update: {
          created_at?: string
          id?: string
          role?: Database["public"]["Enums"]["app_role"]
          user_id?: string
        }
        Relationships: []
      }
      vendors: {
        Row: {
          created_at: string
          created_by: string | null
          id: string
          name: string
          notes: string | null
          phone: string | null
        }
        ComputedFields: never
        Insert: {
          created_at?: string
          created_by?: string | null
          id?: string
          name: string
          notes?: string | null
          phone?: string | null
        }
        Update: {
          created_at?: string
          created_by?: string | null
          id?: string
          name?: string
          notes?: string | null
          phone?: string | null
        }
        Relationships: []
      }
    }
    Views: {
      [_ in never]: never
    }
    Functions: {
      create_token: {
        Args: {
          _amount: number
          _customer_id: string
          _customer_name: string
          _customer_phone: string
          _service: string
        }
        Returns: {
          amount: number
          called_at: string | null
          category: string | null
          completed_at: string | null
          created_at: string
          created_by: string | null
          customer_id: string | null
          customer_name: string | null
          customer_phone: string | null
          day: string
          id: string
          item_id: string | null
          notes: string | null
          payment_method: Database["public"]["Enums"]["payment_method"]
          place: string | null
          priority: number
          quantity: number
          seq: number
          service: string | null
          started_at: string | null
          status: Database["public"]["Enums"]["token_status"]
          token_no: string
          town: string | null
          updated_at: string
        }
        SetofOptions: {
          from: "*"
          to: "tokens"
          isOneToOne: true
          isSetofReturn: false
        }
      }
      current_user_role: {
        Args: Record<PropertyKey, never>
        Returns: Database["public"]["Enums"]["app_role"]
      }
      has_role: {
        Args: {
          _role: Database["public"]["Enums"]["app_role"]
          _user_id: string
        }
        Returns: boolean
      }
      record_purchase_payment:
        | {
            Args: {
              p_amount: number
              p_method: Database["public"]["Enums"]["payment_method"]
              p_note?: string
              p_purchase_id: string
            }
            Returns: {
              amount: number
              amount_paid: number
              category: string | null
              created_at: string
              created_by: string | null
              customer_id: string | null
              customer_name: string | null
              description: string
              entry_date: string
              id: string
              kind: Database["public"]["Enums"]["ledger_kind"]
              notes: string | null
              paid_at: string | null
              payment_method: Database["public"]["Enums"]["payment_method"]
              payment_status: string
              received: boolean
              vendor: string | null
            }
            SetofOptions: {
              from: "*"
              to: "expenses"
              isOneToOne: true
              isSetofReturn: false
            }
          }
        | {
            Args: {
              p_amount: number
              p_method: Database["public"]["Enums"]["payment_method"]
              p_note?: string
              p_paid_at?: string
              p_purchase_id: string
            }
            Returns: {
              amount: number
              amount_paid: number
              category: string | null
              created_at: string
              created_by: string | null
              customer_id: string | null
              customer_name: string | null
              description: string
              entry_date: string
              id: string
              kind: Database["public"]["Enums"]["ledger_kind"]
              notes: string | null
              paid_at: string | null
              payment_method: Database["public"]["Enums"]["payment_method"]
              payment_status: string
              received: boolean
              vendor: string | null
            }
            SetofOptions: {
              from: "*"
              to: "expenses"
              isOneToOne: true
              isSetofReturn: false
            }
          }
    }
    Enums: {
      app_role: "admin" | "staff"
      ledger_kind: "sale" | "expense" | "income" | "purchase"
      payment_method: "cash" | "card" | "upi" | "other" | "bank" | "credit"
      stock_reason: "sale" | "purchase" | "damage" | "return" | "adjustment"
      token_status: "waiting" | "served" | "completed" | "cancelled" | "hold"
    }
    CompositeTypes: {
      [_ in never]: never
    }
  }
}

type DatabaseWithoutInternals = Omit<Database, "__InternalSupabase">

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] &
        DefaultSchema["Views"])
    ? (DefaultSchema["Tables"] &
        DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
        Row: infer R
      }
      ? R
      : never
    : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Insert: infer I
    }
    ? I
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Insert: infer I
      }
      ? I
      : never
    : never

export type TablesUpdate<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends (DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never) = never,
> = DefaultSchemaTableNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"][TableName] extends {
      Update: infer U
    }
    ? U
    : never
  : DefaultSchemaTableNameOrOptions extends keyof DefaultSchema["Tables"]
    ? DefaultSchema["Tables"][DefaultSchemaTableNameOrOptions] extends {
        Update: infer U
      }
      ? U
      : never
    : never

export type Enums<
  DefaultSchemaEnumNameOrOptions extends
    | keyof DefaultSchema["Enums"]
    | { schema: keyof DatabaseWithoutInternals },
  EnumName extends (DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never) = never,
> = DefaultSchemaEnumNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
    ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
    : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends (PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never) = never,
> = PublicCompositeTypeNameOrOptions extends {
  schema: keyof DatabaseWithoutInternals
}
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
    ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
    : never

export const Constants = {
  public: {
    Enums: {
      app_role: ["admin", "staff"],
      ledger_kind: ["sale", "expense", "income", "purchase"],
      payment_method: ["cash", "card", "upi", "other", "bank", "credit"],
      stock_reason: ["sale", "purchase", "damage", "return", "adjustment"],
      token_status: ["waiting", "served", "completed", "cancelled", "hold"],
    },
  },
} as const
