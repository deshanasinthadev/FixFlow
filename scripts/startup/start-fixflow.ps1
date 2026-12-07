param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('ConnectedFrontend', 'ConnectedApi', 'Predictor', 'NextDemo', 'Prototype')]
    [string]$Component,
    [string]$ServerEnvFile = '.env.demo',
    [string]$ApiOrigin = 'http://127.0.0.1:4190',
    [string]$ModelPath = 'ai/artifacts/demo-model.json'
)

$root = (Resolve-Path -LiteralPath (Join-Path $PSScriptRoot '../..')).Path
$previousApi = $env:VITE_FIXFLOW_API
Push-Location -LiteralPath $root
try {
    switch ($Component) {
        ConnectedFrontend {
            Set-Location -LiteralPath 'frontend/connected'
            $env:VITE_FIXFLOW_API = $ApiOrigin
            npm.cmd run dev -- --host 127.0.0.1 --port 4179 --strictPort
        }
        ConnectedApi {
            Set-Location -LiteralPath server
            node "--env-file=$ServerEnvFile" index.mjs
        }
        Predictor {
            py -B -u ai/prediction_api.py $ModelPath
        }
        NextDemo {
            Set-Location -LiteralPath frontend
            npm.cmd run dev
        }
        Prototype {
            Set-Location -LiteralPath 'frontend/connected'
            npm.cmd run dev -- --host 127.0.0.1 --port 4178 --strictPort
        }
    }
    exit $LASTEXITCODE
} finally {
    $env:VITE_FIXFLOW_API = $previousApi
    Pop-Location
}
