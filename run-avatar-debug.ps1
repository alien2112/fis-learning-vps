# Quick Avatar Debug SQL Execution
Write-Host "🔍 Running Avatar Upload Database Debug..." -ForegroundColor Green

# Read SQL file
$sqlFile = "quick-avatar-debug.sql"
$sql = Get-Content $sqlFile

# Create Supabase client
$supabaseUrl = "https://yjhjtaxetxnwjktboapz.supabase.co"
$supabaseKey = "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6InlqaGp0YXhldHhud2prdGJvYXB6LnN1cGFiYXNlLmNvL2F1dGgvdjEiLCJzdWIiOiJlM2ZhMjJiYy1mMDIyLTQ2MjYtOWJkZS1jZGEwYmRlZWZmNzIiLCJhdWQiOiJhdXRoZW50aWNhdGVkIiwiZXhwIjoxNzcxMTUzMzUxLCJpYXQiOjE3NzA1NDg1NTEsImVtYWlsIjoic2FsbWFhYmRlbW9oc2VuMTI2QGdtYWlsLmNvbSIsInBhcG5lIjoiIiwiYXBwX21ldGFkYXRhIjp7InByb3ZpZGVyIjoiZW1haWwiLCJwcm92aWRlcnMiOlsiZW1haWwiXX0sInVzZXJfbWV0YWRhdGEiOnsiZW1haWwiOiJzYWxtYWFiZGVsbW9oc2VuMTI2QGdtYWlsLmNvbSIsImVtYWlsX3ZlcmlmaWVkIjp0cnVlLCJncmFkZSI6NCwibmFtZSI6IlNhbG1hIFNhZmkiLCJwaG9uZSI6IjAxMjA2NTE4NDk2IiwicGhvbmVfdmVyaWZpZWQiOmZhbHNlLCJyb2xlIjoic3R1ZGVudCIsInNjaG9vbCI6IklVIiwic3ViIjoiZTNmYTIyYmMtZjAyMi00NjI2LTliZGUtY2RhMGJkZWVmZjcyIiwidXNlcm5hbWUiOiJzYWxtYWFiZGVsbW9oc2VuMTI2In0sInJvbGUiOiJhdXRoZW50aWNhdGVkIiwiYWFsIjoiYWFsMSIsImFtciIjpbWV0aG9kIjoicGFzc3dvcmQiLCJ0aW1lc3RhbXAiOjE3NzA1NTI0MDN9XSwic2Vzc2lvbl9pZCI6IjUwMjU4ZDhjLWI2YjYtNGMwNi1iYjQ1LThmNmFlNGJkMTdiYyIsImlzX2Fub255bW91cyI6ZmFsc2V9.cyOeZTzCzB59PBQVTwA2HifyXkRS0m88B9fRT-18t7E"

# Execute SQL using curl
Write-Host "📊 Executing SQL queries..." -ForegroundColor Yellow

# Split SQL by semicolons and execute each query
$queries = $sql -split ';'

foreach ($query in $queries) {
    $query = $query.Trim()
    if ($query -eq "") { continue }
    
    Write-Host "📋 Executing: $($query.Substring(0, 50))..." -ForegroundColor Cyan
    
    try {
        $body = @{
            sql = $query
        } | ConvertTo-Json -Compress
        
        $response = Invoke-RestMethod -Uri "$supabaseUrl/rest/v1/rpc/exec" `
            -Method POST `
            -Headers @{
                "apikey" = $supabaseKey
                "Content-Type" = "application/json"
                "Authorization" = "Bearer $supabaseKey"
                "Prefer" = "return=representation=none"
            } `
            -Body $body `
            -ErrorAction Stop
        
        if ($response) {
            Write-Host "✅ Query executed successfully" -ForegroundColor Green
            if ($response.data) {
                Write-Host "📊 Results:" -ForegroundColor White
                $response.data | Format-Table -AutoSize
            }
        }
    } catch {
        Write-Host "❌ Error executing query: $($_.Exception.Message)" -ForegroundColor Red
    }
    Write-Host ""
}

Write-Host "🎯 Debug completed!" -ForegroundColor Green
Write-Host "📖 Check the results above to see avatar bucket status" -ForegroundColor Yellow
