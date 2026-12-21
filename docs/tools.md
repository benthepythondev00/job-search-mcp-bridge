# Tool schemas

Captured from the live hosted server on 2026-12-21 (`tools/list`).

- Server: Job Search MCP: Remote Jobs (7 Boards) & German Jobs (Arbeitsagentur) 2.14.7
- Endpoint: `https://job-search-remote-german-jobs.mcpize.run/mcp`
- Raw schema: [`schema/tools.json`](../schema/tools.json)
- Server handshake and instructions: [`schema/server.json`](../schema/server.json)

## `search_remote_jobs`

Search remote jobs across 7 boards with country-checked remote eligibility (1 call, max 30 jobs, default 15).

Boards: arbeitnow, jobicy, himalayas, remoteok, remotive, workingnomads, weworkremotely.
Cost: 1 tool call = 1 MCPize call. Compact output by default (include_description=false).

Args:
    queries: 1-10 search queries, e.g. ["python developer", "backend"]. Empty returns latest remote jobs.
    platforms: Subset of the 7 boards; empty searches all 7.
    eligible_from: Country names or ISO-2 codes where you can legally work, e.g. ["DE"], ["IN"], ["US"], ["Europe", "EMEA"]. Worldwide jobs always pass; US-only roles are excluded when you pass ["DE"].
    include_unclear_eligibility: When eligible_from is set, also keep jobs that state no country or worldwide rule (default False).
    exclude_hybrid: Drop jobs whose text asks for office days / hybrid attendance (default False).
    visa_sponsorship_only: Keep only jobs whose text explicitly offers visa sponsorship (default False).
    min_salary_usd: Minimum yearly salary in USD (0 disables).
    salary_only: Keep only jobs with published salary data.
    job_types: Filter by full-time, part-time, contract, freelance, internship.
    seniority_levels: Filter by entry, senior, lead, manager, executive, unspecified.
    exclude_keywords: Drop jobs containing any of these terms.
    company_keywords: Keep jobs matching these company names.
    location_keywords: Keep jobs whose location text matches these terms.
    posted_within_days: Only jobs posted within N days (0-365; 0 disables).
    include_description: Include full job description text (default False to keep context small).
    fields: Optional list of field names to keep per job row.
    limit: Number of jobs to return (1-30, default 15).

Returns:
    {"jobs": [...], "count": n, "limit": cap, "dropped_invalid_urls": d, "sources_failed": [...]}.
    Each job includes remote_scope (worldwide, restricted, unknown), eligible_locations,
    eligibility_evidence (exact employer quote), work_arrangement, visa_sponsorship, and validated canonical url.

| Parameter | Type | Required | Default |
| --- | --- | --- | --- |
| `queries` | array of string | null | no | null |
| `platforms` | array of string | null | no | null |
| `eligible_from` | array of string | null | no | null |
| `include_unclear_eligibility` | boolean | no | false |
| `exclude_hybrid` | boolean | no | false |
| `visa_sponsorship_only` | boolean | no | false |
| `min_salary_usd` | integer | no | 0 |
| `salary_only` | boolean | no | false |
| `job_types` | array of string | null | no | null |
| `seniority_levels` | array of string | null | no | null |
| `exclude_keywords` | array of string | null | no | null |
| `company_keywords` | array of string | null | no | null |
| `location_keywords` | array of string | null | no | null |
| `posted_within_days` | integer | no | 0 |
| `include_description` | boolean | no | false |
| `fields` | array of string | null | no | null |
| `limit` | integer | no | 15 |

## `search_german_jobs`

Search Germany's federal Arbeitsagentur Jobsuche board (1 call, max 30 jobs, default 15).

Supports regular employment, Ausbildung/dual study, internships, Minijob, and Homeoffice filters.
Cost: 1 tool call = 1 MCPize call. Compact output by default (include_description=false).

Args:
    keywords: 1-10 German or English roles/skills, e.g. ["Softwareentwickler", "Python"]. Defaults to ["Softwareentwickler"].
    locations: 1-10 German cities, regions, or postcodes, e.g. ["Berlin", "München"]. Defaults to ["Berlin"].
    radius_km: Search radius around each location in km (0-200, default 50).
    offer_type: "1" (Employment), "2" (Self-employment), "4" (Ausbildung / dual study), "34" (Internship / trainee).
    work_schedules: Optional list from vz (Full-time), tz (Part-time), snw (Shift/night/weekend), ho (Homeoffice), mj (Minijob).
    posted_within_days: Maximum posting age in days (0-100; 0 for any age, default 14).
    include_temporary_agencies: Include Zeitarbeit / temporary-work agencies (default False).
    include_description: Fetch and include full job description text (default False for faster, compact output).
    fields: Optional list of field names to keep per job row.
    limit: Number of jobs to return (1-30, default 15).

Returns:
    {"jobs": [...], "count": n, "limit": cap, "dropped_invalid_urls": d, "sources_failed": [...]}.
    Each job includes reference, title, employer, city, region, home_office_possible, details_available,
    and canonical arbeitsagentur.de/jobsuche/jobdetail/{ref} url.

| Parameter | Type | Required | Default |
| --- | --- | --- | --- |
| `keywords` | array of string | null | no | null |
| `locations` | array of string | null | no | null |
| `radius_km` | integer | no | 50 |
| `offer_type` | string | no | 1 |
| `work_schedules` | array of string | null | no | null |
| `posted_within_days` | integer | no | 14 |
| `include_temporary_agencies` | boolean | no | false |
| `include_description` | boolean | no | false |
| `fields` | array of string | null | no | null |
| `limit` | integer | no | 15 |

## `get_german_job_details`

Fetch full details for one German Arbeitsagentur job reference with graceful 404 fallback (1 call).

Cost: 1 tool call = 1 MCPize call. When Arbeitsagentur's detail endpoint returns 404 or omits contact
fields for a valid reference number, returns the search-row summary with details_available=false and the
canonical arbeitsagentur.de/jobsuche/jobdetail/{ref} link instead of failing the tool call.

Args:
    reference: Arbeitsagentur Referenznummer from search_german_jobs, e.g. "10000-1200000000-S".
    fallback_summary: Optional search-row dict returned by search_german_jobs to preserve summary fields if the detail endpoint returns 404.
    include_description: Include the full description text when available (default True).

Returns:
    Normalized German job detail record with reference, url (canonical), details_available (bool),
    contact_emails, contact_phones, and fallback_reason (null when detail fetch succeeded).

| Parameter | Type | Required | Default |
| --- | --- | --- | --- |
| `reference` | string | yes | null |
| `fallback_summary` | object | null | no | null |
| `include_description` | boolean | no | true |

## `search_all_jobs`

Search both 7 remote job boards and Germany's Arbeitsagentur in one call with per-source error isolation (1 call, max 30 jobs, default 15).

Cost: 1 tool call = 1 MCPize call. Runs both sources in parallel; if one source fails or times out,
returns jobs from the remaining source plus a sources_failed array instead of failing the call.

Args:
    query: Role or skill to search across both remote boards and Arbeitsagentur, e.g. "python developer".
    eligible_from: Country names or ISO-2 codes for remote eligibility filtering, e.g. ["DE"] or ["Europe"].
    german_locations: German cities/regions for Arbeitsagentur, e.g. ["Berlin", "München"]. Defaults to ["Berlin"].
    exclude_hybrid: Exclude hybrid roles from remote results (default False).
    visa_sponsorship_only: Keep only remote roles offering visa sponsorship (default False).
    posted_within_days: Maximum posting age in days (0-100, default 14).
    include_description: Include full descriptions (default False to keep context compact).
    fields: Optional list of field names to keep per job row.
    limit: Total combined jobs to return across both sources (1-30, default 15).

Returns:
    {"jobs": [...], "count": n, "remote_count": r, "german_count": g, "limit": cap,
     "dropped_invalid_urls": d, "sources_succeeded": [...], "sources_failed": [...]}.

| Parameter | Type | Required | Default |
| --- | --- | --- | --- |
| `query` | string | yes | null |
| `eligible_from` | array of string | null | no | null |
| `german_locations` | array of string | null | no | null |
| `exclude_hybrid` | boolean | no | false |
| `visa_sponsorship_only` | boolean | no | false |
| `posted_within_days` | integer | no | 14 |
| `include_description` | boolean | no | false |
| `fields` | array of string | null | no | null |
| `limit` | integer | no | 15 |
