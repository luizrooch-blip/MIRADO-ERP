
export type Json = string | number | boolean | null | { [key: string]: Json | undefined } | Json[]

export type Database = {
  
  "public": {
          Tables: {
            "conversations": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"last_message_at": string,"model": string,"pinned": boolean,"project_id": string | null,"title": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"last_message_at"?: string,"model"?: string,"pinned"?: boolean,"project_id"?: string | null,"title"?: string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"last_message_at"?: string,"model"?: string,"pinned"?: boolean,"project_id"?: string | null,"title"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "conversations_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "conversations_workspace_id_project_id_fkey"
      columns: ["workspace_id","project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["workspace_id","id"]
    }
                  ]
                },"credit_entries": {
                  Row: {
                    "created_at": string,"extra_delta": number,"id": string,"idempotency_key": string,"kind": string,"model": string | null,"plan_delta": number,"project_id": string | null,"tokens": number | null,"user_id": string | null,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"extra_delta"?: number,"id"?: string,"idempotency_key": string,"kind": string,"model"?: string | null,"plan_delta"?: number,"project_id"?: string | null,"tokens"?: number | null,"user_id"?: string | null,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"extra_delta"?: number,"id"?: string,"idempotency_key"?: string,"kind"?: string,"model"?: string | null,"plan_delta"?: number,"project_id"?: string | null,"tokens"?: number | null,"user_id"?: string | null,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "credit_entries_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_entries_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "credit_entries_workspace_id_project_id_fkey"
      columns: ["workspace_id","project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["workspace_id","id"]
    }
                  ]
                },"document_sources": {
                  Row: {
                    "created_at": string,"created_by": string | null,"document_id": string,"id": string,"source_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"document_id": string,"id"?: string,"source_id": string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"document_id"?: string,"id"?: string,"source_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_sources_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_sources_workspace_id_document_id_fkey"
      columns: ["workspace_id","document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["workspace_id","id"]
    },{
      foreignKeyName: "document_sources_workspace_id_source_id_fkey"
      columns: ["workspace_id","source_id"]
isOneToOne: false
      referencedRelation: "sources"
      referencedColumns: ["workspace_id","id"]
    }
                  ]
                },"document_versions": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"document_id": string,"id": string,"number": number,"title": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"created_by"?: string | null,"document_id": string,"id"?: string,"number": number,"title"?: string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"document_id"?: string,"id"?: string,"number"?: number,"title"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "document_versions_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "document_versions_workspace_id_document_id_fkey"
      columns: ["workspace_id","document_id"]
isOneToOne: false
      referencedRelation: "documents"
      referencedColumns: ["workspace_id","id"]
    }
                  ]
                },"documents": {
                  Row: {
                    "body": string,"created_at": string,"created_by": string | null,"id": string,"revision": number,"share_token": string | null,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"id": string,"revision"?: number,"share_token"?: string | null,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"revision"?: number,"share_token"?: string | null,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "documents_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "documents_workspace_id_id_fkey"
      columns: ["workspace_id","id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["workspace_id","id"]
    }
                  ]
                },"email_outbox": {
                  Row: {
                    "attempts": number,"created_at": string,"dedupe_key": string | null,"html": string,"id": string,"last_error": string | null,"status": string,"subject": string,"to_email": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attempts"?: number,"created_at"?: string,"dedupe_key"?: string | null,"html": string,"id"?: string,"last_error"?: string | null,"status"?: string,"subject": string,"to_email": string,"updated_at"?: string
                  }
                  Update: {
                    "attempts"?: number,"created_at"?: string,"dedupe_key"?: string | null,"html"?: string,"id"?: string,"last_error"?: string | null,"status"?: string,"subject"?: string,"to_email"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"favorites": {
                  Row: {
                    "created_at": string,"id": string,"item_id": string,"item_type": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"item_id": string,"item_type": string,"user_id"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"item_id"?: string,"item_type"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "favorites_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "favorites_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"files": {
                  Row: {
                    "created_at": string,"created_by": string | null,"id": string,"kind": string,"mime": string,"name": string,"project_id": string | null,"size_bytes": number,"status": string,"storage_path": string | null,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind": string,"mime"?: string,"name": string,"project_id"?: string | null,"size_bytes"?: number,"status"?: string,"storage_path"?: string | null,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"created_by"?: string | null,"id"?: string,"kind"?: string,"mime"?: string,"name"?: string,"project_id"?: string | null,"size_bytes"?: number,"status"?: string,"storage_path"?: string | null,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "files_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "files_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "files_workspace_id_project_id_fkey"
      columns: ["workspace_id","project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["workspace_id","id"]
    }
                  ]
                },"images": {
                  Row: {
                    "aspect": string,"created_at": string,"created_by": string | null,"file_id": string | null,"id": string,"mode": string,"parent_id": string | null,"project_id": string | null,"prompt": string,"seed": number,"status": string,"title": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "aspect"?: string,"created_at"?: string,"created_by"?: string | null,"file_id"?: string | null,"id"?: string,"mode"?: string,"parent_id"?: string | null,"project_id"?: string | null,"prompt"?: string,"seed"?: number,"status"?: string,"title"?: string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "aspect"?: string,"created_at"?: string,"created_by"?: string | null,"file_id"?: string | null,"id"?: string,"mode"?: string,"parent_id"?: string | null,"project_id"?: string | null,"prompt"?: string,"seed"?: number,"status"?: string,"title"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "images_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "images_workspace_id_file_id_fkey"
      columns: ["workspace_id","file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["workspace_id","id"]
    },{
      foreignKeyName: "images_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "images_workspace_id_parent_id_fkey"
      columns: ["workspace_id","parent_id"]
isOneToOne: false
      referencedRelation: "images"
      referencedColumns: ["workspace_id","id"]
    },{
      foreignKeyName: "images_workspace_id_project_id_fkey"
      columns: ["workspace_id","project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["workspace_id","id"]
    }
                  ]
                },"invitations": {
                  Row: {
                    "accepted_at": string | null,"created_at": string,"email": string,"expires_at": string,"id": string,"invited_by": string | null,"role": string,"token_hash": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "accepted_at"?: string | null,"created_at"?: string,"email": string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"role"?: string,"token_hash": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "accepted_at"?: string | null,"created_at"?: string,"email"?: string,"expires_at"?: string,"id"?: string,"invited_by"?: string | null,"role"?: string,"token_hash"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invitations_invited_by_fkey"
      columns: ["invited_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "invitations_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"invoices": {
                  Row: {
                    "amount_cents": number,"created_at": string,"currency": string,"description": string,"id": string,"issued_at": string,"pdf_url": string | null,"status": string,"stripe_invoice_id": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "amount_cents": number,"created_at"?: string,"currency"?: string,"description"?: string,"id"?: string,"issued_at": string,"pdf_url"?: string | null,"status": string,"stripe_invoice_id": string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "amount_cents"?: number,"created_at"?: string,"currency"?: string,"description"?: string,"id"?: string,"issued_at"?: string,"pdf_url"?: string | null,"status"?: string,"stripe_invoice_id"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "invoices_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"job_runs": {
                  Row: {
                    "created_at": string,"detail": string,"id": string,"job": string,"ok": boolean
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"detail"?: string,"id"?: string,"job": string,"ok": boolean
                  }
                  Update: {
                    "created_at"?: string,"detail"?: string,"id"?: string,"job"?: string,"ok"?: boolean
                  }
                  Relationships: [
                    
                  ]
                },"memberships": {
                  Row: {
                    "created_at": string,"id": string,"role": string,"updated_at": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"id"?: string,"role"?: string,"updated_at"?: string,"user_id": string,"workspace_id": string
                  }
                  Update: {
                    "created_at"?: string,"id"?: string,"role"?: string,"updated_at"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "memberships_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "memberships_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"messages": {
                  Row: {
                    "attachments": NonNullable<Json>,"author": string,"body": string,"charge_key": string | null,"conversation_id": string,"created_at": string,"created_by": string | null,"id": string,"status": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "attachments"?: NonNullable<Json>,"author": string,"body": string,"charge_key"?: string | null,"conversation_id": string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"status"?: string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "attachments"?: NonNullable<Json>,"author"?: string,"body"?: string,"charge_key"?: string | null,"conversation_id"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"status"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "messages_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "messages_workspace_id_conversation_id_fkey"
      columns: ["workspace_id","conversation_id"]
isOneToOne: false
      referencedRelation: "conversations"
      referencedColumns: ["workspace_id","id"]
    }
                  ]
                },"notifications": {
                  Row: {
                    "body": string,"created_at": string,"dedupe_key": string | null,"href": string,"id": string,"read_at": string | null,"title": string,"updated_at": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body"?: string,"created_at"?: string,"dedupe_key"?: string | null,"href"?: string,"id"?: string,"read_at"?: string | null,"title": string,"updated_at"?: string,"user_id": string,"workspace_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"dedupe_key"?: string | null,"href"?: string,"id"?: string,"read_at"?: string | null,"title"?: string,"updated_at"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "notifications_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "notifications_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"profiles": {
                  Row: {
                    "appearance": string,"avatar_path": string | null,"created_at": string,"full_name": string,"id": string,"language": string,"notify": NonNullable<Json>,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "appearance"?: string,"avatar_path"?: string | null,"created_at"?: string,"full_name"?: string,"id": string,"language"?: string,"notify"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Update: {
                    "appearance"?: string,"avatar_path"?: string | null,"created_at"?: string,"full_name"?: string,"id"?: string,"language"?: string,"notify"?: NonNullable<Json>,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"projects": {
                  Row: {
                    "archived_at": string | null,"cover_path": string | null,"created_at": string,"created_by": string | null,"description": string,"id": string,"name": string,"progress": number,"status": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "archived_at"?: string | null,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"name": string,"progress"?: number,"status"?: string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "archived_at"?: string | null,"cover_path"?: string | null,"created_at"?: string,"created_by"?: string | null,"description"?: string,"id"?: string,"name"?: string,"progress"?: number,"status"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "projects_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "projects_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"prompts": {
                  Row: {
                    "body": string,"category": string,"created_at": string,"created_by": string | null,"id": string,"model": string | null,"title": string,"updated_at": string,"use_count": number,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"category"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"model"?: string | null,"title": string,"updated_at"?: string,"use_count"?: number,"workspace_id": string
                  }
                  Update: {
                    "body"?: string,"category"?: string,"created_at"?: string,"created_by"?: string | null,"id"?: string,"model"?: string | null,"title"?: string,"updated_at"?: string,"use_count"?: number,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "prompts_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "prompts_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"rate_hits": {
                  Row: {
                    "hits": number,"key": string,"started_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "hits"?: number,"key": string,"started_at"?: string
                  }
                  Update: {
                    "hits"?: number,"key"?: string,"started_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"sources": {
                  Row: {
                    "content": string,"created_at": string,"created_by": string | null,"file_id": string | null,"id": string,"kind": string,"location": string | null,"name": string,"project_id": string | null,"status": string,"synced_at": string,"updated_at": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "content"?: string,"created_at"?: string,"created_by"?: string | null,"file_id"?: string | null,"id"?: string,"kind": string,"location"?: string | null,"name": string,"project_id"?: string | null,"status"?: string,"synced_at"?: string,"updated_at"?: string,"workspace_id": string
                  }
                  Update: {
                    "content"?: string,"created_at"?: string,"created_by"?: string | null,"file_id"?: string | null,"id"?: string,"kind"?: string,"location"?: string | null,"name"?: string,"project_id"?: string | null,"status"?: string,"synced_at"?: string,"updated_at"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "sources_created_by_fkey"
      columns: ["created_by"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sources_workspace_id_file_id_fkey"
      columns: ["workspace_id","file_id"]
isOneToOne: false
      referencedRelation: "files"
      referencedColumns: ["workspace_id","id"]
    },{
      foreignKeyName: "sources_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "sources_workspace_id_project_id_fkey"
      columns: ["workspace_id","project_id"]
isOneToOne: false
      referencedRelation: "projects"
      referencedColumns: ["workspace_id","id"]
    }
                  ]
                },"support_requests": {
                  Row: {
                    "body": string,"created_at": string,"id": string,"status": string,"updated_at": string,"user_id": string,"workspace_id": string
                  }
                  ComputedFields: never
                  Insert: {
                    "body": string,"created_at"?: string,"id"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string,"workspace_id": string
                  }
                  Update: {
                    "body"?: string,"created_at"?: string,"id"?: string,"status"?: string,"updated_at"?: string,"user_id"?: string,"workspace_id"?: string
                  }
                  Relationships: [
                    {
      foreignKeyName: "support_requests_user_id_fkey"
      columns: ["user_id"]
isOneToOne: false
      referencedRelation: "profiles"
      referencedColumns: ["id"]
    },{
      foreignKeyName: "support_requests_workspace_id_fkey"
      columns: ["workspace_id"]
isOneToOne: false
      referencedRelation: "workspaces"
      referencedColumns: ["id"]
    }
                  ]
                },"webhook_events": {
                  Row: {
                    "id": string,"provider": string,"received_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "id": string,"provider": string,"received_at"?: string
                  }
                  Update: {
                    "id"?: string,"provider"?: string,"received_at"?: string
                  }
                  Relationships: [
                    
                  ]
                },"workspaces": {
                  Row: {
                    "created_at": string,"credits_reset_at": string | null,"extra_credits": number,"id": string,"name": string,"plan": string,"plan_credits": number,"plan_ends_at": string | null,"plan_status": string,"seat_limit": number,"storage_limit_bytes": number,"stripe_customer_id": string | null,"stripe_event_at": string | null,"stripe_subscription_id": string | null,"timezone": string,"updated_at": string
                  }
                  ComputedFields: never
                  Insert: {
                    "created_at"?: string,"credits_reset_at"?: string | null,"extra_credits"?: number,"id"?: string,"name": string,"plan"?: string,"plan_credits"?: number,"plan_ends_at"?: string | null,"plan_status"?: string,"seat_limit"?: number,"storage_limit_bytes"?: number,"stripe_customer_id"?: string | null,"stripe_event_at"?: string | null,"stripe_subscription_id"?: string | null,"timezone"?: string,"updated_at"?: string
                  }
                  Update: {
                    "created_at"?: string,"credits_reset_at"?: string | null,"extra_credits"?: number,"id"?: string,"name"?: string,"plan"?: string,"plan_credits"?: number,"plan_ends_at"?: string | null,"plan_status"?: string,"seat_limit"?: number,"storage_limit_bytes"?: number,"stripe_customer_id"?: string | null,"stripe_event_at"?: string | null,"stripe_subscription_id"?: string | null,"timezone"?: string,"updated_at"?: string
                  }
                  Relationships: [
                    
                  ]
                }
          }
          Views: {
            [_ in never]: never
          }
          Functions: {
            "accept_invitation":
{ Args: { "p_token": string }; Returns: string
                           },
"add_credits":
{ Args: { "p_amount": number,"p_key": string,"p_ws": string }; Returns: undefined
                           },
"check_rate":
{ Args: { "p_key": string,"p_max": number,"p_seconds": number }; Returns: boolean
                           },
"clean_favorites":
{ Args: Record<PropertyKey, never>; Returns: undefined
                           },
"create_document":
{ Args: { "p_body": string,"p_title": string,"p_ws": string }; Returns: string
                           },
"create_workspace":
{ Args: { "p_name": string }; Returns: string
                           },
"refund_credits":
{ Args: { "p_key": string,"p_ws": string }; Returns: undefined
                           },
"reserve_file":
{ Args: { "p_kind": string,"p_mime": string,"p_name": string,"p_project": string,"p_size": number,"p_user": string,"p_ws": string }; Returns: string
                           },
"reset_plan_credits":
{ Args: { "p_amount": number,"p_key": string,"p_next": string,"p_ws": string }; Returns: undefined
                           },
"save_document":
{ Args: { "p_body": string,"p_id": string,"p_revision": number,"p_title": string }; Returns: number
                           },
"spend_credits":
{ Args: { "p_amount": number,"p_key": string,"p_kind": string,"p_model"?: string,"p_project"?: string,"p_tokens"?: number,"p_user": string,"p_ws": string }; Returns: number
                           },
"team":
{ Args: { "p_ws": string }; Returns: {
              "email": string,"id": string,"name": string,"role": string,"user_id": string
            }[]
                           },
"usage_stats":
{ Args: { "p_ws": string }; Returns: Json
                           },
"use_prompt":
{ Args: { "p_id": string }; Returns: undefined
                           },
"weekly_digest":
{ Args: Record<PropertyKey, never>; Returns: {
              "email": string,"name": string,"total": number,"user_id": string,"workspace": string
            }[]
                           }
          }
          Enums: {
            [_ in never]: never
          }
          CompositeTypes: {
            [_ in never]: never
          }
        }
}

type DatabaseWithoutInternals = Omit<Database, '__InternalSupabase'>

type DefaultSchema = DatabaseWithoutInternals[Extract<keyof Database, "public">]

export type Tables<
  DefaultSchemaTableNameOrOptions extends
    | keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
        DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? (DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"] &
      DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Views"])[TableName] extends {
      Row: infer R
    }
    ? R
    : never
  : DefaultSchemaTableNameOrOptions extends keyof (DefaultSchema["Tables"] & DefaultSchema["Views"])
  ? (DefaultSchema["Tables"] & DefaultSchema["Views"])[DefaultSchemaTableNameOrOptions] extends {
      Row: infer R
    }
    ? R
    : never
  : never

export type TablesInsert<
  DefaultSchemaTableNameOrOptions extends
    | keyof DefaultSchema["Tables"]
    | { schema: keyof DatabaseWithoutInternals },
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  TableName extends DefaultSchemaTableNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaTableNameOrOptions["schema"]]["Tables"]
    : never = never
> = DefaultSchemaTableNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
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
  EnumName extends DefaultSchemaEnumNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"]
    : never = never
> = DefaultSchemaEnumNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[DefaultSchemaEnumNameOrOptions["schema"]]["Enums"][EnumName]
  : DefaultSchemaEnumNameOrOptions extends keyof DefaultSchema["Enums"]
  ? DefaultSchema["Enums"][DefaultSchemaEnumNameOrOptions]
  : never

export type CompositeTypes<
  PublicCompositeTypeNameOrOptions extends
    | keyof DefaultSchema["CompositeTypes"]
    | { schema: keyof DatabaseWithoutInternals },
  CompositeTypeName extends PublicCompositeTypeNameOrOptions extends {
    schema: keyof DatabaseWithoutInternals
  }
    ? keyof DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"]
    : never = never
> = PublicCompositeTypeNameOrOptions extends { schema: keyof DatabaseWithoutInternals }
  ? DatabaseWithoutInternals[PublicCompositeTypeNameOrOptions["schema"]]["CompositeTypes"][CompositeTypeName]
  : PublicCompositeTypeNameOrOptions extends keyof DefaultSchema["CompositeTypes"]
  ? DefaultSchema["CompositeTypes"][PublicCompositeTypeNameOrOptions]
  : never

export const Constants = {
  "public": {
          Enums: {
            
          }
        }
} as const
