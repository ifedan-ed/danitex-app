// Whether the school boards (GET /api/v1/school, boarding; the school's
// settings on the website). Off, a day school: the app shows no houses,
// roll call or leave from the hostel, as the website does, and the API
// refuses their routes ("Boarding is off for this school"). Read as on
// until the school says otherwise, so a slow or failed read hides nothing
// a boarding school uses.
import { useQuery } from "@tanstack/react-query";

import { api } from "@/api/client";
import { VARIANT } from "./config";

export const SCHOOL_INFO_KEY = ["school", "info"] as const;

export function useBoarding(): boolean {
  return useBoardingKnown().boarding;
}

/** useBoarding, and whether the read has settled (answered or failed):
 * a request a day school would refuse is made only after, so a day school
 * is never sent one while its answer is on the way. */
export function useBoardingKnown(): { boarding: boolean; known: boolean } {
  const q = useQuery({
    queryKey: SCHOOL_INFO_KEY,
    queryFn: () => api.get("/api/v1/school"),
    enabled: VARIANT === "school",
    staleTime: 5 * 60_000,
  });
  return { boarding: q.data?.boarding !== false, known: q.isSuccess || q.isError };
}
