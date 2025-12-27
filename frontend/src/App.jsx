import React, { useState, useEffect } from 'react';
import axios from 'axios';
import apiConfig from './config';
import './App.css';

// Create axios instance with base URL
const api = axios.create({
  baseURL: apiConfig.baseURL,
  timeout: apiConfig.timeout,
});

function App() {
  const [digest, setDigest] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState(null);
  const [error, setError] = useState(null);
  const [fetchingRandom, setFetchingRandom] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!digest.trim()) return;

    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const response = await api.post('/api/explain', { digest });
      setResult(response.data);
    } catch (err) {
      if (err.response?.status === 429) {
        // Rate limit exceeded - show funny message
        const retryAfter = err.response?.data?.retryAfter || 60;
        const message = err.response?.data?.message || err.response?.data?.error || `🤖 I need a moment to breathe. Rate limit exceeded. Retry in ${retryAfter} second${retryAfter !== 1 ? 's' : ''}.`;
        setError(message);
      } else {
        setError(err.response?.data?.error || err.message || 'Failed to explain transaction');
      }
    } finally {
      setLoading(false);
    }
  };

  const handleRandomTransaction = async () => {
    setFetchingRandom(true);
    setError(null);
    setResult(null);

    try {
      // Fetch random transaction digest
      const randomResponse = await api.get('/api/random-txn');
      
      if (!randomResponse.data || !randomResponse.data.digest) {
        throw new Error('Invalid response from server');
      }
      
      const randomDigest = randomResponse.data.digest;
      
      // Set the digest (user can keep fetching random transactions even if rate limited)
      setDigest(randomDigest);
      
      // Now explain the transaction (this will be rate limited if user hit limit)
      setLoading(true);
      try {
        const explainResponse = await api.post('/api/explain', { digest: randomDigest });
        setResult(explainResponse.data);
      } catch (explainErr) {
        // Handle rate limit error from explanation
        if (explainErr.response?.status === 429) {
          const retryAfter = explainErr.response?.data?.retryAfter || 60;
          const message = explainErr.response?.data?.message || explainErr.response?.data?.error || `🤖 I need a moment to breathe. Rate limit exceeded. Retry in ${retryAfter} second${retryAfter !== 1 ? 's' : ''}.`;
          setError(message);
        } else {
          setError(explainErr.response?.data?.error || explainErr.message || 'Failed to explain transaction');
        }
        setLoading(false);
        setFetchingRandom(false);
        return; // Exit early to prevent clearing error
      }
    } catch (err) {
      console.error('Random transaction error:', err);
      // Random transaction endpoint doesn't have rate limiting
      const errorMessage = err.response?.data?.error || err.message || 'Failed to fetch random transaction';
      setError(errorMessage);
    } finally {
      setLoading(false);
      setFetchingRandom(false);
    }
  };

  return (
    <div className="app">
      <div className="container">
        <header className="header">
          <h1>🔍 Sui Transaction Explainer</h1>
          <p>Understand what happened in any Sui transaction</p>
        </header>

        <form onSubmit={handleSubmit} className="form">
          <div className="input-group">
            <input
              type="text"
              value={digest}
              onChange={(e) => setDigest(e.target.value)}
              placeholder="Paste transaction digest or Sui Explorer URL"
              className="input"
              disabled={loading || fetchingRandom}
            />
            <button type="submit" className="button" disabled={loading || fetchingRandom}>
              {loading ? 'Analyzing...' : 'Explain Transaction'}
            </button>
          </div>
          <div className="random-txn-section">
            <button
              type="button"
              onClick={handleRandomTransaction}
              className="button-random"
              disabled={loading || fetchingRandom}
            >
              {fetchingRandom ? '🔄 Finding Random Transaction...' : '🎲 Fetch Random Transaction'}
            </button>
          </div>
        </form>

        {error && (
          <div className="error">
            <strong>Error:</strong> {error}
          </div>
        )}

        {loading && <LoadingScreen />}

        {result && !loading && <TransactionResult data={result} />}

        <footer className="app-footer">
          <p>
            Made with 💜 by{' '}
            <a
              href="https://x.com/Devendra_116/"
              target="_blank"
              rel="noopener noreferrer"
              className="footer-link"
            >
              @Devendra_116
            </a>
            {' '}— because blockchain transactions shouldn't be a mystery! 🕵️‍♂️
          </p>
        </footer>
      </div>
    </div>
  );
}

// Loading screen component with rotating messages
function LoadingScreen() {
  const [messageIndex, setMessageIndex] = useState(0);

  const loadingMessages = [
    '🔍 Analyzing transaction details...',
    '📊 Processing blockchain data...',
    '🤖 Generating AI explanation...',
    '✨ Almost there, finalizing results...',
    '🎯 Crafting your personalized summary...',
  ];

  // Rotate loading messages every 3.5 seconds (less frequent to avoid eye strain)
  useEffect(() => {
    const messageInterval = setInterval(() => {
      setMessageIndex((prev) => (prev + 1) % loadingMessages.length);
    }, 3500);

    return () => {
      clearInterval(messageInterval);
    };
  }, []);

  return (
    <div className="loading-screen">
      <div className="loading-content">
        <div className="loading-message-container">
          <p className="loading-message" key={messageIndex}>
            {loadingMessages[messageIndex]}
          </p>
        </div>

        <div className="loading-dots">
          <span></span>
          <span></span>
          <span></span>
        </div>
      </div>
    </div>
  );
}

// Helper function to get protocol URL
function getProtocolUrl(protocol) {
  if (!protocol) return null;
  
  const protocolUrls = {
    'Cetus': 'https://cetus.zone',
    'Turbos': 'https://turbos.finance',
    'BlueMove': 'https://bluemove.net',
    'SuiSwap': 'https://suiswap.finance',
    'MoveX': 'https://movex.fun',
    'Kriya': 'https://kriya.finance',
    'Aftermath': 'https://aftermath.finance',
    'FlowX': 'https://flowx.fi',
  };
  
  return protocolUrls[protocol] || null;
}

// Helper function to check if string is a valid Sui address
function isValidAddress(str) {
  if (!str || typeof str !== 'string') return false;
  // Sui addresses are 66 characters (0x + 64 hex chars)
  return /^0x[a-fA-F0-9]{64}$/.test(str);
}

// Component for address link
function AddressLink({ address, className = '', children }) {
  if (!isValidAddress(address)) {
    return <span className={className}>{children}</span>;
  }
  
  return (
    <a
      href={`https://suiexplorer.com/address/${address}`}
      target="_blank"
      rel="noopener noreferrer"
      className={`${className} address-link`}
      title={`View ${address} on Sui Explorer`}
    >
      {children}
    </a>
  );
}

function TransactionResult({ data }) {
  const { explanation, flow, rawData, digest, context } = data;

  const getConfidenceColor = (confidence) => {
    if (confidence >= 0.9) return '#10b981'; // green
    if (confidence >= 0.75) return '#3b82f6'; // blue
    if (confidence >= 0.6) return '#f59e0b'; // yellow
    return '#ef4444'; // red
  };

  const getTransactionTypeLabel = (type) => {
    const labels = {
      swap: '🔄 Swap',
      liquidity: '💧 Liquidity',
      transfer: '📤 Transfer',
      nft: '🖼️ NFT',
      contract_interaction: '⚙️ Contract',
      other: '📋 Other',
    };
    return labels[type] || '📋 Other';
  };

  const protocolUrl = getProtocolUrl(explanation.protocol);

  return (
    <div className="result">
      <div className="result-header">
        <h2>Transaction Explanation</h2>
        <a
          href={`https://suiexplorer.com/txblock/${digest}`}
          target="_blank"
          rel="noopener noreferrer"
          className="explorer-link"
        >
          View on Sui Explorer →
        </a>
      </div>

      {/* One-liner with confidence score */}
      {explanation.oneLiner && (
        <div className="oneliner-card">
          <div className="oneliner-content">
            <div className="oneliner-text">{explanation.oneLiner}</div>
            <div className="oneliner-meta">
              {explanation.transactionType && (
                <span className="tx-type-badge">
                  {getTransactionTypeLabel(explanation.transactionType)}
                </span>
              )}
              {explanation.confidence !== undefined && (
                <span 
                  className="confidence-badge"
                  style={{ backgroundColor: getConfidenceColor(explanation.confidence) }}
                >
                  Confidence: {(explanation.confidence * 100).toFixed(0)}%
                </span>
              )}
            </div>
          </div>
        </div>
      )}

      {explanation.protocol && (
        <div className="protocol-badge">
          <strong>Protocol:</strong>{' '}
          {protocolUrl ? (
            <a
              href={protocolUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="protocol-link"
            >
              {explanation.protocol} ↗
            </a>
          ) : (
            explanation.protocol
          )}
        </div>
      )}

      <div className="summary-card">
        <h3>📝 Summary</h3>
        <p className="summary-text">{explanation.summary || explanation.details}</p>
      </div>

      <div className="details-card">
        <h3>📋 Details</h3>
        <p>{explanation.details}</p>
      </div>

      <div className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Gas Used</div>
          <div className="stat-value">{explanation.gasUsed || rawData.gasUsed} SUI</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Status</div>
          <div className={`stat-value status-${explanation.status || rawData.status}`}>
            {explanation.status || rawData.status || 'Unknown'}
          </div>
        </div>
        {explanation.objectsCreated !== undefined && (
          <div className="stat-card">
            <div className="stat-label">Objects Created</div>
            <div className="stat-value">{explanation.objectsCreated}</div>
          </div>
        )}
        {explanation.objectsTransferred !== undefined && (
          <div className="stat-card">
            <div className="stat-label">Objects Transferred</div>
            <div className="stat-value">{explanation.objectsTransferred}</div>
          </div>
        )}
      </div>

      {flow && (flow.sender || flow.recipients.length > 0 || flow.transfers.length > 0) && (
        <div className="flow-card">
          <h3>🔄 Transaction Flow</h3>
          <TransactionFlow flow={flow} />
        </div>
      )}

      {context?.addressesInvolved && context.addressesInvolved.length > 0 && (
        <div className="addresses-card">
          <h3>📍 All Addresses Involved</h3>
          <div className="addresses-list">
            {context.addressesInvolved.map((address, idx) => (
              <AddressLink key={idx} address={address} className="address-item">
                {truncateAddress(address)}
              </AddressLink>
            ))}
          </div>
        </div>
      )}

      {explanation.keyParticipants && explanation.keyParticipants.length > 0 && (
        <div className="participants-card">
          <h3>👥 Key Participants</h3>
          <div className="participants-list">
            {explanation.keyParticipants.map((participant, idx) => (
              <AddressLink key={idx} address={participant} className="participant-badge">
                {truncateAddress(participant)}
              </AddressLink>
            ))}
          </div>
        </div>
      )}

      {explanation.assetsInvolved && explanation.assetsInvolved.length > 0 && (
        <div className="assets-card">
          <h3>💰 Assets Involved</h3>
          <div className="assets-list">
            {explanation.assetsInvolved.map((asset, idx) => (
              <span key={idx} className="asset-badge">{asset}</span>
            ))}
          </div>
        </div>
      )}

      {explanation.moveCalls && explanation.moveCalls.length > 0 && (
        <div className="move-calls-card">
          <h3>📦 Move Calls</h3>
          <ul>
            {explanation.moveCalls.map((call, idx) => (
              <li key={idx}>{call}</li>
            ))}
          </ul>
        </div>
      )}

      {rawData.objectChanges && rawData.objectChanges.length > 0 && (
        <div className="objects-card">
          <h3>📦 Object Changes</h3>
          <div className="object-changes">
            {rawData.objectChanges.map((change, idx) => (
              <div key={idx} className="object-change">
                <span className={`change-type type-${change.type}`}>{change.type}</span>
                <span className="object-id">
                  <AddressLink address={change.objectId}>
                    {truncateAddress(change.objectId)}
                  </AddressLink>
                </span>
                {change.objectType && (
                  <span className="object-type">{change.objectType}</span>
                )}
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function TransactionFlow({ flow }) {
  return (
    <div className="flow-visualization">
      {flow.sender && (
        <div className="flow-node sender">
          <div className="node-label">Sender</div>
          <div className="node-address">
            <AddressLink address={flow.sender}>
              {truncateAddress(flow.sender)}
            </AddressLink>
          </div>
        </div>
      )}

      {flow.sender && flow.recipients.length > 0 && (
        <div className="flow-arrow">→</div>
      )}

      {flow.recipients.length > 0 && (
        <div className="flow-recipients">
          {flow.recipients.map((recipient, idx) => (
            <div key={idx} className="flow-node recipient">
              <div className="node-label">Recipient {idx + 1}</div>
              <div className="node-address">
                <AddressLink address={recipient}>
                  {truncateAddress(recipient)}
                </AddressLink>
              </div>
            </div>
          ))}
        </div>
      )}

      {flow.transfers.length > 0 && (
        <div className="flow-transfers">
          <h4>Transfers:</h4>
          {flow.transfers.map((transfer, idx) => (
            <div key={idx} className="transfer-item">
              <span className="transfer-type">{transfer.type}</span>
              <span className="transfer-object">
                <AddressLink address={transfer.objectId}>
                  {truncateAddress(transfer.objectId)}
                </AddressLink>
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function truncateAddress(address) {
  if (!address) return '';
  if (address.length <= 12) return address;
  return `${address.slice(0, 6)}...${address.slice(-6)}`;
}

export default App;

