"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { supabase } from "@/lib/supabase";

type Theatre = {
  id: string;
  name: string;
  city: string;
  state: string;
  watch_status: string;
  latitude: number | null;
  longitude: number | null;
};

type WatchRequest = {
  id: string;
  theatre_id: string;
  requested_by: string;
  status: string;
  created_at: string;
};

type Attack = {
  id: string;
  theatre_id: string;
  description: string | null;
  status: "active" | "resolved";
  alarm_active: boolean;
  created_at: string;
};

type Incident = {
  id: string;
  code: string;
  name: string;
  latitude: number | null;
  longitude: number | null;
};

const TRAGEDY_THEATRE_D12 = [
  "Academy of Music",
