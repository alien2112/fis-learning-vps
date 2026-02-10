/**
 * Test Avatar URL Accessibility
 * Run this to test if the avatar URL is working
 */

const { supabaseAdmin } = require('./src/config/supabase');
const storageService = require('./src/services/storage.service');

async function testAvatarUrl() {
  console.log('🔍 Testing avatar URL accessibility...\n');
  
  try {
    // Test 1: Check if bucket exists
    console.log('1. Checking avatars bucket...');
    const { data: buckets, error: bucketError } = await supabaseAdmin.storage.listBuckets();
    if (bucketError) throw bucketError;
    
    const avatarBucket = buckets.find(b => b.name === 'avatars');
    if (!avatarBucket) {
      console.log('❌ Avatar bucket does not exist');
      return;
    }
    console.log('✅ Avatar bucket exists:', avatarBucket.name);
    console.log('   Public:', avatarBucket.public);
    console.log('   File size limit:', avatarBucket.file_size_limit);
    
    // Test 2: Check policies
    console.log('\n2. Checking storage policies...');
    const { data: policies, error: policyError } = await supabaseAdmin
      .rpc('exec', {
        sql: `
          SELECT policyname, permissive, roles, cmd 
          FROM pg_policies 
          WHERE tablename = 'objects' 
          AND schemaname = 'storage'
          AND (policyname LIKE '%avatar%' OR policyname LIKE '%Avatar%')
          ORDER BY policyname
        `
      });
    
    if (policyError) {
      console.log('❌ Error checking policies:', policyError.message);
    } else {
      console.log('✅ Found', policies?.length || 0, 'avatar-related policies');
      policies?.forEach(policy => {
        console.log(`   - ${policy.policyname} (${policy.cmd})`);
      });
    }
    
    // Test 3: Check files in bucket
    console.log('\n3. Checking files in avatars bucket...');
    const { data: files, error: filesError } = await supabaseAdmin.storage
      .from('avatars')
      .list('', { limit: 10 });
    
    if (filesError) {
      console.log('❌ Error listing files:', filesError.message);
    } else {
      console.log('✅ Found', files?.length || 0, 'files in bucket');
      files?.forEach(file => {
        console.log(`   - ${file.name} (${file.size || 0} bytes)`);
      });
    }
    
    // Test 4: Test specific user folder
    const userId = '394699a6-8230-4cb5-b86c-8f8f0fd7c761';
    console.log(`\n4. Checking user folder: ${userId}...`);
    
    const { data: userFiles, error: userFilesError } = await supabaseAdmin.storage
      .from('avatars')
      .list(userId, { limit: 10 });
    
    if (userFilesError) {
      console.log('❌ Error listing user files:', userFilesError.message);
    } else {
      console.log('✅ Found', userFiles?.length || 0, 'files in user folder');
      userFiles?.forEach(file => {
        console.log(`   - ${file.name} (${file.size || 0} bytes)`);
        
        // Test 5: Generate and test URL for each file
        const filePath = `${userId}/${file.name}`;
        const publicUrl = storageService.getAvatarPublicUrl(filePath);
        console.log(`   📸 Public URL: ${publicUrl}`);
        
        // Test URL accessibility
        console.log(`   🔗 Testing URL accessibility...`);
        fetch(publicUrl)
          .then(response => {
            if (response.ok) {
              console.log(`   ✅ URL accessible (${response.status})`);
            } else {
              console.log(`   ❌ URL failed (${response.status})`);
            }
          })
          .catch(err => {
            console.log(`   ❌ URL error: ${err.message}`);
          });
      });
    }
    
    // Test 6: Test bucket setup
    console.log('\n5. Testing bucket setup...');
    try {
      await storageService.ensureAvatarBucketExists();
      console.log('✅ Bucket setup completed');
    } catch (error) {
      console.log('❌ Bucket setup failed:', error.message);
    }
    
  } catch (error) {
    console.error('❌ Test failed:', error.message);
  }
}

// Run the test
testAvatarUrl();
