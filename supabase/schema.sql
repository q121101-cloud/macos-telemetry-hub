-- Supabase Schema for macOS Hardware & Battery Telemetry Hub

create table if not exists public.telemetry_snapshots (
    device_id text primary key,
    device_name text not null default 'macOS Telemetry Hub',
    metrics jsonb not null,
    created_at timestamp with time zone default timezone('utc'::text, now()) not null,
    updated_at timestamp with time zone default timezone('utc'::text, now()) not null
);

-- Enable Row Level Security (RLS)
alter table public.telemetry_snapshots enable row level security;

-- Allow public reads for dashboard HUD clients
create policy "Allow public read access"
    on public.telemetry_snapshots
    for select using (true);

-- Allow authenticated and anonymous insert/upsert for telemetry daemons
create policy "Allow upsert for telemetry clients"
    on public.telemetry_snapshots
    for insert with check (true);

create policy "Allow update for telemetry clients"
    on public.telemetry_snapshots
    for update using (true);

-- Enable Supabase Realtime for live web HUD streaming
alter publication supabase_realtime add table public.telemetry_snapshots;
