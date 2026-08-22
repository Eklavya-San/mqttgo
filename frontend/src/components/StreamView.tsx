import React from 'react';
import SubscriptionSidebar from './SubscriptionSidebar';
import MessageStream from './MessageStream';
import TelemetrySidebar from './TelemetrySidebar';

const StreamView = () => {
    return (
        <div className="flex-1 flex overflow-hidden bg-surface">
            <div className="w-60 shrink-0 h-full border-r border-outline-variant/10">
                <SubscriptionSidebar />
            </div>
            <MessageStream />
            <TelemetrySidebar />
        </div>
    );
};

export default StreamView;
