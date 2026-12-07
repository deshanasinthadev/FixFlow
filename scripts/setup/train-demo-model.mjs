import { resolve, sep } from 'node:path'
import { pathToFileURL } from 'node:url'
import { prepareDemo } from '../../database/demo-data/demo-fixtures.mjs'

// Regenerate the synthetic model without connecting to MySQL or seeding any records.
const directory = process.argv[2] ? pathToFileURL(resolve(process.argv[2]) + sep) : undefined
const { model_version, evaluation } = await prepareDemo(undefined, directory)
console.log(JSON.stringify({ model_version, evaluation }, null, 2))
