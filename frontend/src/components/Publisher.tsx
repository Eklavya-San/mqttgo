import React, { useState } from 'react';
import { useMqttStore } from '../store/useMqttStore';
import { Send, Plus } from 'lucide-react';
import * as App from '../../wailsjs/go/main/App';

const Publisher = () => {
    const { activeConnectionId, publish } = useMqttStore();
    const [topic, setTopic] = useState('test/topic');
    const [payload, setPayload] = useState('{"hello": "world"}');

    const handlePublish = () => {
        if (!activeConnectionId) return;
        publish(activeConnectionId, topic, payload, 1, false);
    };

    if (!activeConnectionId) return null;

    return (
        <div className="publisher-panel">
            <div className="pub-inputs">
                <div style={{ flex: 1, display: 'flex', gap: '8px' }}>
                    <input 
                        className="input-field" 
                        style={{ flex: 1 }}
                        placeholder="Publish Topic" 
                        value={topic}
                        onChange={(e) => setTopic(e.target.value)}
                    />
                    <button className="btn-primary" onClick={handlePublish}>
                        <Send size={16} />
                    </button>
                </div>
            </div>
            <textarea 
                className="payload-editor" 
                placeholder="Message Payload (Text/JSON)"
                value={payload}
                onChange={(e) => setPayload(e.target.value)}
            />
        </div>
    );
};

export default Publisher;
