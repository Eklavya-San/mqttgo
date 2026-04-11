import React from 'react';
import SubscriptionSidebar from './SubscriptionSidebar';
import MessageStream from './MessageStream';
import TelemetrySidebar from './TelemetrySidebar';

const StreamView = () => {
    return (
        <div className="flex-1 flex overflow-hidden bg-surface">
            <SubscriptionSidebar />
            <MessageStream />
            <TelemetrySidebar />
        </div>
    );
};

export default StreamView;
