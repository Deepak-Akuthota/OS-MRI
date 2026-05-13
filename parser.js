const fs = require('fs');
const csv = require('csv-parser');
const path = require('path');

const args = process.argv.slice(2);

if (args.length < 2) {
  console.log('\n❌ ERROR: Missing configuration arguments.');
  console.log('👉 USAGE: node parser.js <filename.csv> <process_name> "<Display Name>" <Optional_Max_Nodes>');
  process.exit(1);
}

const INPUT_FILE = args[0]; 
const TARGET_PROCESS = args[1].toLowerCase();       
const ROOT_NAME = args[2] || TARGET_PROCESS; 
const MAX_NODES = args[3] ? parseInt(args[3]) : 2000; 

console.log(`\n🔍 Scanning [${INPUT_FILE}] for '${TARGET_PROCESS}'...`);
const rawEvents = [];
let lastEvent = null;

if (!fs.existsSync(INPUT_FILE)) {
    console.log(`❌ ERROR: Cannot find file '${INPUT_FILE}'.`);
    process.exit(1);
}

const isNoise = (operation, pathStr) => {
    const op = operation.toLowerCase();
    const p = pathStr.toLowerCase();
    if (op.includes('thread') || op.includes('process profiling')) return true;
    if (p.includes('.dll') || p.includes('.mui') || p.includes('.sys')) return true;
    if (p.includes('windows\\system32')) return true;
    if (p.includes('hkcu\\software\\microsoft\\windows') || p.includes('classes\\local settings')) return true;
    return false;
};

fs.createReadStream(INPUT_FILE) 
  .pipe(csv())
  .on('data', (row) => {
    const processName = row['Process Name'] ? row['Process Name'].toLowerCase() : '';
    const operation = row['Operation'] || '';
    const fullPath = row['Path'] || '';
    const result = row['Result'] || '';
    
    if (processName.includes(TARGET_PROCESS)) {
      if (!isNoise(operation, fullPath)) {
          const cleanPath = fullPath.split('\\').pop();
          
          // FOLDING LOGIC: Aggregate identical contiguous calls
          if (lastEvent && lastEvent.operation === operation && lastEvent.path === cleanPath) {
              lastEvent.count += 1;
          } else {
              lastEvent = { operation, path: cleanPath, result, count: 1 };
              rawEvents.push(lastEvent);
          }
      }
    }
  })
  .on('end', () => {
    if (rawEvents.length === 0) {
        console.log(`⚠️ WARNING: Found 0 unique events.\n`);
        process.exit(1);
    }

    const rootNode = { name: ROOT_NAME, children: [] };
    const limit = Math.min(rawEvents.length, MAX_NODES);
    
    for (let i = 0; i < limit; i += 5) {
        if(!rawEvents[i]) break;
        
        let mainCall = {
            name: `${rawEvents[i].operation} \n ${rawEvents[i].path.substring(0, 15)}`,
            attributes: { Status: rawEvents[i].result, Multiplier: rawEvents[i].count },
            children: []
        };

        for (let j = 1; j <= 4; j++) {
            if (rawEvents[i + j]) {
                mainCall.children.push({
                    name: rawEvents[i + j].operation,
                    attributes: { Target: rawEvents[i + j].path.substring(0, 15), Multiplier: rawEvents[i + j].count }
                });
            }
        }
        rootNode.children.push(mainCall);
    }

    const outputPath = path.join(__dirname, 'frontend', 'src', 'treeData.json');
    fs.writeFileSync(outputPath, JSON.stringify(rootNode, null, 2));
    console.log(`🚀 SUCCESS: Folded treeData.json injected!`);
  });