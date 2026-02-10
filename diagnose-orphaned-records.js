const { supabaseAdmin } = require('./backend/config/supabase');

async function diagnoseOrphanedRecords() {
  console.log('🔍 Diagnosing orphaned records...');
  
  const problematicUserId = '062a2a09-df5f-4c2d-b027-ec21f68549bb';
  
  try {
    // Check if this user exists in different tables
    const checks = [
      { table: 'auth.users', column: 'id', name: 'Auth Users' },
      { table: 'public.users', column: 'id', name: 'Public Users' },
      { table: 'public.notifications', column: 'user_id', name: 'Notifications' },
      { table: 'public.student_profiles', column: 'user_id', name: 'Student Profiles' },
      { table: 'public.streaks', column: 'user_id', name: 'Streaks' },
      { table: 'public.user_devices', column: 'user_id', name: 'User Devices' },
      { table: 'public.guardians', column: 'user_id', name: 'Guardians' },
      { table: 'public.exams', column: 'user_id', name: 'Exams' },
      { table: 'public.materials', column: 'user_id', name: 'Materials' },
      { table: 'public.quiz_attempts', column: 'user_id', name: 'Quiz Attempts' },
      { table: 'public.study_plans', column: 'user_id', name: 'Study Plans' },
      { table: 'public.user_badges', column: 'user_id', name: 'User Badges' },
      { table: 'public.ai_requests', column: 'user_id', name: 'AI Requests' },
      { table: 'public.daily_logs', column: 'user_id', name: 'Daily Logs' },
      { table: 'public.saved_videos', column: 'user_id', name: 'Saved Videos' }
    ];
    
    console.log(`\n📊 Checking for user ID: ${problematicUserId}\n`);
    
    for (const check of checks) {
      try {
        const { data, error, count } = await supabaseAdmin
          .from(check.table.replace('public.', ''))
          .select('*', { count: 'exact' })
          .eq(check.column, problematicUserId);
        
        if (error) {
          console.log(`❌ ${check.name}: Error - ${error.message}`);
        } else {
          console.log(`${count > 0 ? '✅' : '⭕'} ${check.name}: ${count} record(s) found`);
        }
      } catch (err) {
        console.log(`❌ ${check.name}: Failed to check - ${err.message}`);
      }
    }
    
    // Now check for ALL orphaned records
    console.log('\n🔍 Checking for ALL orphaned records...\n');
    
    const orphanedChecks = [
      { table: 'notifications', column: 'user_id' },
      { table: 'student_profiles', column: 'user_id' },
      { table: 'streaks', column: 'user_id' },
      { table: 'user_devices', column: 'user_id' },
      { table: 'guardians', column: 'user_id' },
      { table: 'guardian_students', column: 'student_id' },
      { table: 'exams', column: 'user_id' },
      { table: 'materials', column: 'user_id' },
      { table: 'quiz_attempts', column: 'user_id' },
      { table: 'study_plans', column: 'user_id' },
      { table: 'user_badges', column: 'user_id' },
      { table: 'ai_requests', column: 'user_id' },
      { table: 'daily_logs', column: 'user_id' },
      { table: 'saved_videos', column: 'user_id' }
    ];
    
    let totalOrphaned = 0;
    
    for (const check of orphanedChecks) {
      try {
        // For user_devices, check against auth.users directly
        const referenceTable = check.table === 'user_devices' ? 'auth.users' : 'public.users';
        const referenceColumn = check.table === 'user_devices' ? 'id' : 'id';
        
        const { data, error, count } = await supabaseAdmin
          .rpc('get_orphaned_records', {
            p_table_name: check.table,
            p_column_name: check.column,
            p_reference_table: referenceTable,
            p_reference_column: referenceColumn
          });
        
        if (error) {
          // Fallback to manual check if RPC doesn't exist
          const { count: fallbackCount, error: fallbackError } = await supabaseAdmin
            .from(check.table)
            .select('*', { count: 'exact', head: true })
            .is(check.column, 'null');
          
          if (fallbackError) {
            console.log(`❌ ${check.table}: Error - ${fallbackError.message}`);
          } else {
            console.log(`⭕ ${check.table}: ${fallbackCount} null user_id records`);
            totalOrphaned += fallbackCount;
          }
        } else {
          console.log(`🔴 ${check.table}: ${count} orphaned records`);
          totalOrphaned += count;
        }
      } catch (err) {
        console.log(`❌ ${check.table}: Failed - ${err.message}`);
      }
    }
    
    console.log(`\n📈 Total orphaned records found: ${totalOrphaned}`);
    
    if (totalOrphaned > 0) {
      console.log('\n⚠️  Run the safe_automatic_cleanup.sql script to fix these issues');
    } else {
      console.log('\n✅ No orphaned records found!');
    }
    
  } catch (error) {
    console.error('❌ Diagnosis failed:', error.message);
  }
}

// Create a helper RPC function if it doesn't exist
async function createHelperFunction() {
  const createFunctionSQL = `
    CREATE OR REPLACE FUNCTION public.get_orphaned_records(
      p_table_name TEXT,
      p_column_name TEXT,
      p_reference_table TEXT,
      p_reference_column TEXT
    )
    RETURNS TABLE(count BIGINT) AS $$
    BEGIN
      RETURN QUERY
      EXECUTE format('
        SELECT COUNT(*) 
        FROM %I 
        WHERE %I NOT IN (SELECT %I FROM %I)',
        p_table_name, p_column_name, p_reference_column, p_reference_table
      );
    END;
    $$ LANGUAGE plpgsql SECURITY DEFINER;
  `;
  
  try {
    await supabaseAdmin.rpc('exec_sql', { sql: createFunctionSQL });
  } catch (error) {
    // Function might already exist, that's fine
    console.log('Helper function setup skipped');
  }
}

// Run if called directly
if (require.main === module) {
  diagnoseOrphanedRecords();
}

module.exports = { diagnoseOrphanedRecords };
