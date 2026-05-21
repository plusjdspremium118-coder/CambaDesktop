import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = 'https://eabuxrbmtvbzxappktje.supabase.co';
const SUPABASE_ANON_KEY = 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImVhYnV4cmJtdHZienhhcHBrdGplIiwicm9sZSI6ImFub24iLCJpYXQiOjE3NzkzMzQ2MzksImV4cCI6MjA5NDkxMDYzOX0.i2VEi2vdlAAPDGd6FcKx0ak6YzXy_KHVRXJXCrwa1aA';

export const supabase = createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
