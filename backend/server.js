import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import { GoogleGenerativeAI } from '@google/generative-ai';
import axios from 'axios';

dotenv.config();

const app = express();
const PORT = process.env.PORT || 3001;

// CORS configuration - allow specific origins in production
const corsOptions = {
  origin: process.env.FRONTEND_URL || process.env.CORS_ORIGIN || '*',
  credentials: true,
  optionsSuccessStatus: 200,
};

app.use(cors(corsOptions));
app.use(express.json());

// Rate limiting: Track requests per IP address
const rateLimitStore = new Map(); // IP -> { count, resetTime }

// Rate limit configuration
const RATE_LIMIT_WINDOW = 60 * 1000; // 1 minute in milliseconds

/**
 * Rate limiting middleware
 */
function rateLimiter(req, res, next) {
  // Get client IP address (handle proxies)
  const forwarded = req.headers['x-forwarded-for'];
  const clientIp = forwarded 
    ? forwarded.split(',')[0].trim() 
    : req.ip || req.connection.remoteAddress || req.socket.remoteAddress || 'unknown';
  
  const now = Date.now();
  const userLimit = rateLimitStore.get(clientIp);

  // Check if user has exceeded rate limit
  if (userLimit) {
    if (now < userLimit.resetTime) {
      // Still within the rate limit window
      const remainingTime = Math.ceil((userLimit.resetTime - now) / 1000);
      return res.status(429).json({
        error: `🤖 I need a moment to breathe. Rate limit exceeded. Retry in ${remainingTime} second${remainingTime !== 1 ? 's' : ''}.`,
        message: `🤖 I need a moment to breathe. Rate limit exceeded. Retry in ${remainingTime} second${remainingTime !== 1 ? 's' : ''}.`,
        retryAfter: remainingTime,
      });
    } else {
      // Window expired, reset
      rateLimitStore.delete(clientIp);
    }
  }

  // Set new rate limit window
  rateLimitStore.set(clientIp, {
    count: 1,
    resetTime: now + RATE_LIMIT_WINDOW,
  });

  // Clean up old entries periodically (every 5 minutes)
  if (Math.random() < 0.01) { // ~1% chance on each request
    const cutoff = now - RATE_LIMIT_WINDOW;
    for (const [ip, data] of rateLimitStore.entries()) {
      if (data.resetTime < cutoff) {
        rateLimitStore.delete(ip);
      }
    }
  }

  next();
}

// Initialize Gemini AI
const genAI = new GoogleGenerativeAI(process.env.GEMINI_API_KEY || '');

// Sui RPC endpoint (mainnet)
const SUI_RPC_URL = process.env.SUI_RPC_URL || 'https://fullnode.mainnet.sui.io';

/**
 * Fetch transaction details from Sui RPC
 */
async function fetchTransactionDetails(digest) {
  try {
    const response = await axios.post(SUI_RPC_URL, {
      jsonrpc: '2.0',
      id: 1,
      method: 'sui_getTransactionBlock',
      params: [digest, {
        showInput: true,
        showEffects: true,
        showEvents: true,
        showObjectChanges: true,
        showBalanceChanges: true,
      }],
    });

    if (response.data.error) {
      throw new Error(response.data.error.message || 'Failed to fetch transaction');
    }

    return response.data.result;
  } catch (error) {
    console.error('Error fetching transaction:', error);
    throw error;
  }
}

/**
 * Get a random transaction from the current/latest checkpoint
 */
async function getRandomRecentTransaction() {
  try {
    // Get the latest checkpoint
    const checkpointResponse = await axios.post(SUI_RPC_URL, {
      jsonrpc: '2.0',
      id: 1,
      method: 'sui_getLatestCheckpointSequenceNumber',
      params: [],
    });

    if (checkpointResponse.data.error) {
      throw new Error(checkpointResponse.data.error.message || 'Failed to fetch latest checkpoint');
    }

    const latestCheckpoint = checkpointResponse.data.result;

    // Fetch the latest checkpoint to get transactions
    const latestCheckpointResponse = await axios.post(SUI_RPC_URL, {
      jsonrpc: '2.0',
      id: 1,
      method: 'sui_getCheckpoint',
      params: [latestCheckpoint.toString()],
    });

    if (latestCheckpointResponse.data.error) {
      throw new Error(latestCheckpointResponse.data.error.message || 'Failed to fetch checkpoint');
    }

    const checkpoint = latestCheckpointResponse.data.result;
    
    if (!checkpoint || !checkpoint.transactions || checkpoint.transactions.length === 0) {
      // If latest checkpoint has no transactions, try previous checkpoints
      for (let i = 1; i <= 5; i++) {
        const checkpointNum = latestCheckpoint - i;
        if (checkpointNum < 0) break;
        
        try {
          const prevCheckpointResponse = await axios.post(SUI_RPC_URL, {
            jsonrpc: '2.0',
            id: 1,
            method: 'sui_getCheckpoint',
            params: [checkpointNum.toString()],
          });

          if (prevCheckpointResponse.data.result?.transactions?.length > 0) {
            const transactions = prevCheckpointResponse.data.result.transactions;
            const randomIndex = Math.floor(Math.random() * transactions.length);
            return transactions[randomIndex];
          }
        } catch (err) {
          console.error(`Error fetching checkpoint ${checkpointNum}:`, err.message);
          continue;
        }
      }
      
      throw new Error('No transactions found in recent checkpoints');
    }

    // Pick a random transaction from the latest checkpoint
    const transactions = checkpoint.transactions;
    const randomIndex = Math.floor(Math.random() * transactions.length);
    return transactions[randomIndex];
  } catch (error) {
    console.error('Error getting random transaction:', error);
    throw error;
  }
}

/**
 * Fetch package information from Sui RPC
 */
async function fetchPackageInfo(packageId) {
  try {
    const response = await axios.post(SUI_RPC_URL, {
      jsonrpc: '2.0',
      id: 1,
      method: 'sui_getObject',
      params: [packageId, {
        showContent: true,
        showType: true,
        showOwner: true,
        showPreviousTransaction: true,
        showStorageRebate: true,
        showDisplay: true,
      }],
    });

    if (response.data.error) {
      return null;
    }

    return response.data.result;
  } catch (error) {
    console.error(`Error fetching package ${packageId}:`, error.message);
    return null;
  }
}

/**
 * Fetch object details from Sui RPC
 */
async function fetchObjectDetails(objectId) {
  try {
    const response = await axios.post(SUI_RPC_URL, {
      jsonrpc: '2.0',
      id: 1,
      method: 'sui_getObject',
      params: [objectId, {
        showContent: true,
        showType: true,
        showOwner: true,
        showDisplay: true,
      }],
    });

    if (response.data.error) {
      return null;
    }

    return response.data.result;
  } catch (error) {
    console.error(`Error fetching object ${objectId}:`, error.message);
    return null;
  }
}

/**
 * Fetch multiple objects in parallel (batch)
 */
async function fetchObjectsBatch(objectIds) {
  const uniqueIds = [...new Set(objectIds)].slice(0, 10); // Limit to 10 to avoid timeout
  const promises = uniqueIds.map(id => fetchObjectDetails(id));
  const results = await Promise.allSettled(promises);
  
  const objectMap = {};
  results.forEach((result, idx) => {
    if (result.status === 'fulfilled' && result.value) {
      objectMap[uniqueIds[idx]] = result.value;
    }
  });
  
  return objectMap;
}

/**
 * Extract coin type from balance change or object type
 */
function extractCoinType(balanceChange) {
  if (!balanceChange) return null;
  
  // Try to get coin type from balance change
  if (balanceChange.coinType) {
    return balanceChange.coinType;
  }
  
  // Try to extract from object type
  const objectType = balanceChange.objectType || '';
  if (objectType.includes('Coin<')) {
    const match = objectType.match(/Coin<([^>]+)>/);
    if (match) return match[1];
  }
  
  return null;
}

/**
 * Format coin type for display (extract readable name)
 */
function formatCoinType(coinType) {
  if (!coinType) return null;
  
  // Handle 0x2::sui::SUI
  if (coinType === '0x2::sui::SUI' || coinType.includes('sui::SUI')) {
    return 'SUI';
  }
  
  // Extract type name from full path
  const parts = coinType.split('::');
  if (parts.length >= 3) {
    return parts[parts.length - 1]; // Last part is usually the coin name
  }
  
  return coinType;
}

/**
 * Parse events for meaningful information
 */
function parseEvents(events) {
  if (!events || !Array.isArray(events)) return [];
  
  return events.map(event => {
    const parsed = {
      type: event.type || 'Unknown',
      packageId: null,
      module: null,
      eventName: null,
      data: event.parsedJson || event.bcs || {},
    };
    
    // Extract package, module, event name from type
    if (event.type) {
      const parts = event.type.split('::');
      if (parts.length >= 3) {
        parsed.packageId = parts[0];
        parsed.module = parts[1];
        parsed.eventName = parts[2];
      }
    }
    
    return parsed;
  });
}

/**
 * Extract all addresses involved in transaction
 */
function extractAllAddresses(txData) {
  const addresses = new Set();
  
  // Sender
  if (txData.transaction?.data?.sender) {
    addresses.add(txData.transaction.data.sender);
  }
  
  // From balance changes
  txData.balanceChanges?.forEach(change => {
    if (change.owner) {
      if (typeof change.owner === 'string') {
        addresses.add(change.owner);
      } else if (change.owner.AddressOwner) {
        addresses.add(change.owner.AddressOwner);
      } else if (change.owner.ObjectOwner) {
        addresses.add(change.owner.ObjectOwner);
      }
    }
  });
  
  // From object changes
  txData.objectChanges?.forEach(change => {
    if (change.owner) {
      if (typeof change.owner === 'string') {
        addresses.add(change.owner);
      } else if (change.owner.AddressOwner) {
        addresses.add(change.owner.AddressOwner);
      } else if (change.owner.ObjectOwner) {
        addresses.add(change.owner.ObjectOwner);
      }
    }
  });
  
  // From events (if they contain addresses)
  txData.events?.forEach(event => {
    if (event.parsedJson) {
      const jsonStr = JSON.stringify(event.parsedJson);
      // Try to find addresses in event data (basic heuristic)
      const addressMatches = jsonStr.match(/0x[a-fA-F0-9]{64}/g);
      if (addressMatches) {
        addressMatches.forEach(addr => addresses.add(addr));
      }
    }
  });
  
  return Array.from(addresses);
}

/**
 * Identify known Sui protocols from package ID or module names
 * This is a basic mapping - can be expanded with more protocols
 */
function identifyProtocol(packageIds, moveCalls) {
  // Known protocol package IDs (these are examples - actual IDs may differ)
  const protocolPatterns = {
    'cetus': ['cetus', 'clmm', 'amm'],
    'turbos': ['turbos', 'turbos-finance'],
    'bluemove': ['bluemove', 'blue_move'],
    'suiswap': ['suiswap', 'sui_swap'],
    'movex': ['movex'],
    'kriya': ['kriya'],
    'aftermath': ['aftermath'],
    'flowx': ['flowx'],
  };
  
  // Check package IDs
  for (const pkgId of packageIds) {
    const pkgIdLower = pkgId.toLowerCase();
    for (const [protocol, patterns] of Object.entries(protocolPatterns)) {
      for (const pattern of patterns) {
        if (pkgIdLower.includes(pattern)) {
          return protocol.charAt(0).toUpperCase() + protocol.slice(1);
        }
      }
    }
  }
  
  // Check module names from move calls
  for (const call of moveCalls) {
    const moduleLower = (call.module || '').toLowerCase();
    for (const [protocol, patterns] of Object.entries(protocolPatterns)) {
      for (const pattern of patterns) {
        if (moduleLower.includes(pattern)) {
          return protocol.charAt(0).toUpperCase() + protocol.slice(1);
        }
      }
    }
  }
  
  return null;
}

/**
 * Extract Move call details from transaction
 */
function extractMoveCalls(txData) {
  const calls = [];
  
  // Try different transaction data structures
  let transactionData = null;
  
  // Check various possible paths
  if (txData.transaction?.data?.transaction) {
    transactionData = txData.transaction.data.transaction;
  } else if (txData.transaction?.data) {
    transactionData = txData.transaction.data;
  } else if (txData.transaction) {
    transactionData = txData.transaction;
  }
  
  if (!transactionData) return calls;
  
  // Handle ProgrammableTransaction
  if (transactionData.kind === 'ProgrammableTransaction' || transactionData.transactions) {
    const commands = transactionData.transactions || [];
    commands.forEach((cmd) => {
      if (cmd.MoveCall) {
        const call = cmd.MoveCall;
        calls.push({
          package: call.package,
          module: call.module,
          function: call.function,
          arguments: call.arguments || [],
        });
      }
    });
  }
  
  // Handle direct MoveCall transaction
  if (transactionData.kind === 'MoveCall' || transactionData.MoveCall) {
    const call = transactionData.MoveCall || transactionData;
    calls.push({
      package: call.package,
      module: call.module,
      function: call.function,
      arguments: call.arguments || [],
    });
  }
  
  return calls;
}

/**
 * Analyze transaction type based on data
 */
function analyzeTransactionType(txData, moveCalls) {
  const indicators = {
    isTransfer: false,
    isSwap: false,
    isLiquidity: false,
    isContractInteraction: false,
    isNFT: false,
    isCoinTransfer: false,
  };

  // Check Move calls for transaction type
  moveCalls.forEach((call) => {
    const funcName = call.function?.toLowerCase() || '';
    const moduleName = call.module?.toLowerCase() || '';
    
    // Swap indicators
    if (funcName.includes('swap') || funcName.includes('exchange') || 
        moduleName.includes('swap') || moduleName.includes('dex')) {
      indicators.isSwap = true;
    }
    
    // Liquidity indicators
    if (funcName.includes('add_liquidity') || funcName.includes('deposit') ||
        funcName.includes('remove_liquidity') || funcName.includes('withdraw') ||
        moduleName.includes('liquidity') || moduleName.includes('pool')) {
      indicators.isLiquidity = true;
    }
    
    // Transfer indicators
    if (funcName.includes('transfer') || funcName.includes('send')) {
      indicators.isTransfer = true;
    }
    
    // NFT indicators
    if (funcName.includes('mint') || funcName.includes('nft') ||
        moduleName.includes('nft') || moduleName.includes('collection')) {
      indicators.isNFT = true;
    }
  });

  // Check object changes
  txData.objectChanges?.forEach((change) => {
    const objectType = change.objectType?.toLowerCase() || '';
    if (objectType.includes('coin')) {
      indicators.isCoinTransfer = true;
    }
    if (objectType.includes('nft') || objectType.includes('collection')) {
      indicators.isNFT = true;
    }
  });

  // Check balance changes
  if (txData.balanceChanges && txData.balanceChanges.length > 0) {
    indicators.isCoinTransfer = true;
  }

  // Contract interaction if there are Move calls but not simple transfers
  if (moveCalls.length > 0 && !indicators.isTransfer && !indicators.isCoinTransfer) {
    indicators.isContractInteraction = true;
  }

  return indicators;
}

/**
 * Format transaction data for Gemini prompt with enhanced context
 */
async function formatTransactionData(txData, packageInfo = {}, objectDetails = {}) {
  const moveCalls = extractMoveCalls(txData);
  const txType = analyzeTransactionType(txData, moveCalls);
  const allAddresses = extractAllAddresses(txData);
  const parsedEvents = parseEvents(txData.events);
  
  // Format Move calls as strings for better readability
  const formattedMoveCalls = moveCalls.map(call => {
    const pkg = typeof call.package === 'string' ? call.package : call.package?.slice(0, 10) + '...';
    return `${pkg}::${call.module}::${call.function}`;
  });
  
  // Extract coin types from balance changes
  const coinTypes = [];
  const balanceDetails = txData.balanceChanges?.map(change => {
    const coinType = extractCoinType(change);
    const formattedType = formatCoinType(coinType);
    if (formattedType && !coinTypes.includes(formattedType)) {
      coinTypes.push(formattedType);
    }
    return {
      owner: change.owner,
      coinType: formattedType || coinType,
      amount: change.amount,
      sequenceNumber: change.sequenceNumber,
    };
  }) || [];
  
  // Extract package IDs from move calls
  const packageIds = [...new Set(moveCalls.map(call => {
    const pkg = call.package;
    return typeof pkg === 'string' ? pkg : null;
  }).filter(Boolean))];
  
  // Add package info context
  const packageContext = packageIds.map(pkgId => {
    const info = packageInfo[pkgId];
    return {
      packageId: pkgId,
      hasInfo: !!info,
      // Include any available package metadata
    };
  });
  
  // Extract object metadata
  const objectMetadata = {};
  Object.entries(objectDetails).forEach(([objectId, details]) => {
    if (details?.data?.content) {
      const content = details.data.content;
      objectMetadata[objectId] = {
        type: details.data.type,
        display: details.data.display?.data || null,
        hasMetadata: true,
      };
    }
  });
  
  const data = {
    digest: txData.digest,
    timestamp: txData.timestampMs,
    sender: txData.transaction?.data?.sender || null,
    allAddresses: allAddresses,
    gas: {
      computationCost: txData.effects?.gasUsed?.computationCost || 0,
      storageCost: txData.effects?.gasUsed?.storageCost || 0,
      storageRebate: txData.effects?.gasUsed?.storageRebate || 0,
    },
    status: txData.effects?.status?.status,
    transactionType: txData.transaction?.data?.transaction?.kind || 'Unknown',
    moveCalls: formattedMoveCalls,
    moveCallsDetailed: moveCalls,
    packageContext: packageContext,
    coinTypes: coinTypes,
    balanceDetails: balanceDetails,
    objectChanges: txData.objectChanges || [],
    objectMetadata: objectMetadata,
    events: parsedEvents,
    transactionIndicators: txType,
    // Include full transaction for context
    transaction: txData.transaction,
  };

  return JSON.stringify(data, null, 2);
}

/**
 * Generate human-readable explanation using Gemini
 */
async function generateExplanation(txData, packageInfo = {}, objectDetails = {}) {
  const formattedData = await formatTransactionData(txData, packageInfo, objectDetails);
  const moveCalls = extractMoveCalls(txData);
  const txType = analyzeTransactionType(txData, moveCalls);
  const allAddresses = extractAllAddresses(txData);
  const parsedEvents = parseEvents(txData.events);
  
  // Build transaction type context
  const typeContext = [];
  if (txType.isSwap) typeContext.push('swap/exchange');
  if (txType.isLiquidity) typeContext.push('liquidity operation');
  if (txType.isNFT) typeContext.push('NFT operation');
  if (txType.isCoinTransfer) typeContext.push('coin transfer');
  if (txType.isContractInteraction) typeContext.push('contract interaction');
  if (txType.isTransfer) typeContext.push('object transfer');
  
  // Build enhanced context summary
  const coinTypes = [];
  txData.balanceChanges?.forEach(change => {
    const coinType = formatCoinType(extractCoinType(change));
    if (coinType && !coinTypes.includes(coinType)) coinTypes.push(coinType);
  });
  
  const prompt = `You are an expert blockchain transaction analyzer specializing in Sui blockchain transactions. Your task is to analyze transaction data and provide clear, accurate explanations.

Here is the transaction data:
${formattedData}

Transaction Type Indicators:
${JSON.stringify(txType, null, 2)}

Move Calls Detected:
${JSON.stringify(moveCalls, null, 2)}

All Addresses Involved:
${JSON.stringify(allAddresses, null, 2)}

Coin Types Involved:
${JSON.stringify(coinTypes, null, 2)}

Parsed Events:
${JSON.stringify(parsedEvents.slice(0, 10), null, 2)}

Package Information Available:
${Object.keys(packageInfo).length > 0 ? 'Yes - package metadata has been fetched' : 'No - only package IDs available'}

Object Metadata Available:
${Object.keys(objectDetails).length > 0 ? `Yes - ${Object.keys(objectDetails).length} objects have metadata` : 'No - only object IDs available'}

Based on the transaction data, analyze and identify:
1. **Transaction Type**: Determine if this is a:
   - Token/Coin Swap (DEX trade)
   - Liquidity Addition/Removal (LP operations)
   - Simple Transfer (coin or object transfer)
   - NFT Mint/Transfer
   - Contract Interaction (smart contract call)
   - Other (specify)

2. **Key Details**: Identify:
   - Who sent the transaction (sender address from allAddresses)
   - Who received assets (recipients from allAddresses, excluding sender)
   - What assets were involved (use coinTypes array, check objectMetadata for NFT names/collections)
   - Amounts transferred (check balanceDetails for specific amounts)
   - Any new objects created (check objectChanges)
   - Any objects mutated or transferred (check objectChanges)
   - Specific event data that reveals transaction purpose (use parsedEvents)

3. **Context**: Provide context about:
   - The purpose of the transaction (use events, moveCalls, and package context)
   - The protocol or dApp involved (analyze package IDs - common Sui protocols include: Cetus, Turbos, BlueMove, SuiSwap, etc.)
   - The specific Move functions called and what they do (infer from function names and module names)
   - Any notable events that occurred (events often contain the most useful information - check parsedEvents)
   - Coin types involved (use coinTypes array - SUI, USDC, etc.)
   - Relationships between addresses (who sent to whom based on balanceChanges and objectChanges)

Format your response as JSON with the following structure:
{
  "oneLiner": "A single, clear sentence describing what this transaction did (e.g., 'Alice swapped 100 SUI for 50 USDC on a DEX')",
  "confidence": 0.95,
  "transactionType": "swap" | "liquidity" | "transfer" | "nft" | "contract_interaction" | "other",
  "summary": "Brief 2-3 sentence summary",
  "details": "Detailed explanation paragraph (3-5 sentences) explaining what happened, who was involved, what assets moved, and why",
  "objectsCreated": number,
  "objectsTransferred": number,
  "objectsMutated": number,
  "gasUsed": "X.XXX SUI",
  "moveCalls": ["package::module::function", ...],
  "protocol": "Protocol name if identifiable, else null",
  "status": "success" or "failure",
  "keyParticipants": ["address1", "address2"],
  "assetsInvolved": ["asset1", "asset2"]
}

Confidence Score Guidelines:
- 0.95-1.0: Very clear transaction type with obvious indicators
- 0.85-0.94: Clear transaction type with good indicators
- 0.75-0.84: Likely transaction type but some ambiguity
- 0.65-0.74: Uncertain, multiple possibilities
- Below 0.65: Very unclear, generic explanation

Be specific, accurate, and conversational. Use the transaction type indicators and Move calls to make informed decisions.`;

  try {
    const model = genAI.getGenerativeModel({ model: 'gemini-2.5-flash-lite' });
    const result = await model.generateContent(prompt);
    const response = await result.response;
    const text = response.text();
    
    // Try to extract JSON from the response
    const jsonMatch = text.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      try {
        const parsed = JSON.parse(jsonMatch[0]);
        // Ensure required fields exist with defaults
        return {
          oneLiner: parsed.oneLiner || parsed.summary || 'Transaction processed',
          confidence: parsed.confidence || 0.75,
          transactionType: parsed.transactionType || 'other',
          summary: parsed.summary || parsed.oneLiner || 'Transaction processed',
          details: parsed.details || text,
          objectsCreated: parsed.objectsCreated || 0,
          objectsTransferred: parsed.objectsTransferred || 0,
          objectsMutated: parsed.objectsMutated || 0,
          gasUsed: parsed.gasUsed || calculateGasUsed(txData),
          moveCalls: parsed.moveCalls || [],
          protocol: parsed.protocol || null,
          status: parsed.status || txData.effects?.status?.status || 'unknown',
          keyParticipants: parsed.keyParticipants || [],
          assetsInvolved: parsed.assetsInvolved || [],
        };
      } catch (e) {
        console.error('Error parsing JSON response:', e);
        // If JSON parsing fails, return as text with defaults
        return {
          oneLiner: 'Transaction processed on Sui blockchain',
          confidence: 0.5,
          transactionType: 'other',
          summary: 'Transaction processed',
          details: text,
          gasUsed: calculateGasUsed(txData),
          status: txData.effects?.status?.status || 'unknown',
          moveCalls: [],
        };
      }
    }
    
    return {
      oneLiner: 'Transaction processed on Sui blockchain',
      confidence: 0.5,
      transactionType: 'other',
      summary: 'Transaction processed',
      details: text,
      gasUsed: calculateGasUsed(txData),
      status: txData.effects?.status?.status || 'unknown',
      moveCalls: [],
    };
  } catch (error) {
    console.error('Error generating explanation:', error);
    throw error;
  }
}

/**
 * Calculate gas used in SUI
 */
function calculateGasUsed(txData) {
  const computationCost = txData.effects?.gasUsed?.computationCost || 0;
  const storageCost = txData.effects?.gasUsed?.storageCost || 0;
  const storageRebate = txData.effects?.gasUsed?.storageRebate || 0;
  
  const totalMist = BigInt(computationCost) + BigInt(storageCost) - BigInt(storageRebate);
  const totalSui = Number(totalMist) / 1_000_000_000;
  
  return totalSui.toFixed(9);
}

/**
 * Extract transaction flow data for visualization
 */
function extractTransactionFlow(txData) {
  const flow = {
    sender: null,
    recipients: [],
    objects: [],
    transfers: [],
  };

  // Extract sender from transaction
  if (txData.transaction?.data?.sender) {
    flow.sender = txData.transaction.data.sender;
  }

  // Extract transfers from object changes
  txData.objectChanges?.forEach((change) => {
    if (change.type === 'transferred' || change.type === 'mutated') {
      if (change.owner && typeof change.owner === 'object') {
        if (change.owner.AddressOwner) {
          flow.recipients.push(change.owner.AddressOwner);
        }
      }
      
      flow.transfers.push({
        objectId: change.objectId,
        type: change.type,
        owner: change.owner,
        objectType: change.objectType,
      });
    }
    
    if (change.type === 'created') {
      flow.objects.push({
        objectId: change.objectId,
        type: 'created',
        objectType: change.objectType,
      });
    }
  });

  // Remove duplicates
  flow.recipients = [...new Set(flow.recipients)];

  return flow;
}

/**
 * API endpoint to explain a transaction
 */
app.post('/api/explain', rateLimiter, async (req, res) => {
  try {
    const { digest } = req.body;

    if (!digest) {
      return res.status(400).json({ error: 'Transaction digest is required' });
    }

    // Extract digest from URL if provided
    let txDigest = digest.trim();
    if (txDigest.includes('/txblock/')) {
      txDigest = txDigest.split('/txblock/')[1].split('?')[0].split('#')[0];
    }

    // Fetch transaction details
    const txData = await fetchTransactionDetails(txDigest);

    // Extract Move calls to get package IDs
    const moveCalls = extractMoveCalls(txData);
    const packageIds = [...new Set(moveCalls.map(call => {
      const pkg = call.package;
      return typeof pkg === 'string' ? pkg : null;
    }).filter(Boolean))];
    
    // Try to identify protocol
    const identifiedProtocol = identifyProtocol(packageIds, moveCalls);

    // Extract object IDs from object changes
    const objectIds = [];
    txData.objectChanges?.forEach(change => {
      if (change.objectId) objectIds.push(change.objectId);
      if (change.published) objectIds.push(change.published.packageId);
    });

    // Fetch package info and object details in parallel
    const [packageInfoResults, objectDetailsResults] = await Promise.allSettled([
      Promise.all(packageIds.slice(0, 5).map(pkgId => 
        fetchPackageInfo(pkgId).then(info => ({ pkgId, info }))
      )),
      fetchObjectsBatch(objectIds.slice(0, 10)),
    ]);

    // Build package info map
    const packageInfo = {};
    if (packageInfoResults.status === 'fulfilled') {
      packageInfoResults.value.forEach(({ pkgId, info }) => {
        if (info) packageInfo[pkgId] = info;
      });
    }

    // Object details are already a map
    const objectDetails = objectDetailsResults.status === 'fulfilled' 
      ? objectDetailsResults.value 
      : {};

    // Generate explanation with enhanced context
    const explanation = await generateExplanation(txData, packageInfo, objectDetails);
    
    // If protocol wasn't identified by AI, use our detection
    if (!explanation.protocol && identifiedProtocol) {
      explanation.protocol = identifiedProtocol;
    }

    // Extract flow data
    const flow = extractTransactionFlow(txData);

    // Extract additional context
    const allAddresses = extractAllAddresses(txData);
    const coinTypes = [];
    txData.balanceChanges?.forEach(change => {
      const coinType = formatCoinType(extractCoinType(change));
      if (coinType && !coinTypes.includes(coinType)) coinTypes.push(coinType);
    });

    // Combine all data
    const result = {
      digest: txDigest,
      explanation,
      flow,
      context: {
        addressesInvolved: allAddresses,
        coinTypes: coinTypes,
        packagesAnalyzed: packageIds.length,
        objectsAnalyzed: Object.keys(objectDetails).length,
      },
      rawData: {
        timestamp: txData.timestampMs,
        status: txData.effects?.status?.status,
        gasUsed: calculateGasUsed(txData),
        objectChanges: txData.objectChanges || [],
      },
    };

    res.json(result);
  } catch (error) {
    console.error('Error explaining transaction:', error);
    res.status(500).json({
      error: error.message || 'Failed to explain transaction',
    });
  }
});

app.get('/api/health', (req, res) => {
  res.json({ status: 'ok' });
});

/**
 * API endpoint to get a random recent transaction
 * No rate limit - users can fetch random transactions freely
 */
app.get('/api/random-txn', async (req, res) => {
  try {
    const digest = await getRandomRecentTransaction();
    res.json({ digest });
  } catch (error) {
    console.error('[API] Error getting random transaction:', error);
    res.status(500).json({
      error: error.message || 'Failed to get random transaction',
    });
  }
});

app.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Make sure to set GEMINI_API_KEY in your .env file`);
});

