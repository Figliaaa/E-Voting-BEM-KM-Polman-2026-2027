use laravel::event::Event;
use serde::Serialize;

#[derive(Event, Serialize, Clone)]
#[event(broadcast(public = "pemira.live"))]
pub struct VoteCastEvent {
    pub session_id: i64,
    pub session_name: String,
    pub total_votes: i64,
    pub total_dpt: i64,
}
