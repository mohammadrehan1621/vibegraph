$ErrorActionPreference = "Stop"
node "$PSScriptRoot\verify-all.mjs"
exit $LASTEXITCODE
