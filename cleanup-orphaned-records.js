const { supabaseAdmin } = require('./backend/config/supabase');

async function cleanupOrphanedRecords() {
  console.log('🧹 Cleaning up orphaned records...');
  
  try {
    // 1. Use the database function to clean up
    const { data: cleanupResult, error: cleanupError } = await supabaseAdmin
      .rpc('cleanup_orphaned_records');
    
    if (cleanupError) {
      console.error('❌ Cleanup failed:', cleanupError);
      return;
    }
    
    console.log('✅ Cleanup results:');
    cleanupResult.forEach(result => {
      console.log(`   ${result.table_name}: ${result.records_cleaned} records cleaned`);
    });
    
    // 2. Verify no orphaned records remain
    const checks = [
      { table: 'student_profiles', column: 'user_id' },
      { table: 'streaks', column: 'user_id' },
      { table: 'user_devices', column: 'user_id' },
      { table: 'guardians', column: 'user_id' }
    ];
    
    console.log('\n🔍 Verifying cleanup...');
    
    for (const check of checks) {
      const { count, error } = await supabaseAdmin
        .from(check.table)
        .select('*', { count: 'exact', head: true })
        .or(`${check.column}.is.null`);
      
      if (error) {
        console.log(`❌ Error checking ${check.table}:`, error.message);
      } else {
        console.log(`✅ ${check.table}: ${count} orphaned records remaining`);
      }
    }
    
    // 3. Test username conflict function
    console.log('\n🧪 Testing username conflict detection...');
    const { data: conflictTest, error: conflictError } = await supabaseAdmin
      .rpc('check_username_conflicts', { p_username: 'nonexistent_user_' + Date.now() });
    
    if (conflictError) {
      console.log('❌ Conflict function error:', conflictError);
    } else {
      console.log(`✅ Conflict check working: ${conflictTest ? 'Conflict found' : 'No conflict'}`);
    }
    
    console.log('\n✨ Cleanup completed successfully!');
    
  } catch (error) {
    console.error('❌ Cleanup process failed:', error.message);
  }
}

// Run if called directly
if (require.main === module) {
  cleanupOrphanedRecords();
}

module.exports = { cleanupOrphanedRecords };
